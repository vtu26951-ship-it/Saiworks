import argparse
import json
import re
import shutil
import sys
from pathlib import Path

try:
    import fitz
    from PIL import Image, ImageChops
except ModuleNotFoundError:
    fitz = None
    Image = None
    ImageChops = None


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DESIGN_DIR = ROOT / "Design"
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "design-extracted"
DEFAULT_CATALOG_PATH = ROOT / "assets" / "design-folder-data.json"


def safe_slug(value):
    value = re.sub(r"[^a-zA-Z0-9_-]+", "-", str(value).strip())
    return re.sub(r"-+", "-", value).strip("-") or "design"


def category_label(pdf_path, input_dir):
    category = pdf_path.parent.relative_to(input_dir).as_posix()
    return "Design" if category == "." else category


def code_from_page(page, pdf_stem, page_number):
    text = page.get_text("text") or ""

    patterns = [
        r"Design\s*Code\s*:\s*([A-Za-z0-9_-]+)",
        r"Design\s*Code\s+([A-Za-z0-9_-]+)",
        r"\b((?:HB|BH|HBA|HBBH|H)\s*-?\s*[A-Za-z0-9_-]{2,})\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.I)
        if match:
            return re.sub(r"\s+", "", match.group(1)).upper()

    if text.strip() and "catalog" in text.lower() and page_number == 1:
        return ""
    return f"{safe_slug(pdf_stem).upper()}-{page_number:03d}"


def render_page_to_image(page, scale):
    pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    return Image.frombytes("RGB", [pixmap.width, pixmap.height], pixmap.samples)


def content_bbox(image, background=(255, 255, 255), tolerance=18):
    bg = Image.new("RGB", image.size, background)
    diff = ImageChops.difference(image, bg).convert("L")
    mask = diff.point(lambda value: 255 if value > tolerance else 0)
    return mask.getbbox()


def horizontal_design_bands(image):
    width, height = image.size
    pixels = image.convert("RGB").load()
    rows = []

    for y in range(height):
        dark_samples = 0
        for x in range(0, width, 4):
            r, g, b = pixels[x, y]
            if r < 45 and g < 45 and b < 45:
                dark_samples += 1
        rows.append(dark_samples >= max(12, width // 36))

    bands = []
    start = None
    gap = 0
    for y, active in enumerate(rows):
        if active:
            if start is None:
                start = y
            gap = 0
        elif start is not None:
            gap += 1
            if gap > 6:
                end = y - gap
                if end - start > 80:
                    bands.append((start, end))
                start = None
                gap = 0

    if start is not None and height - start > 80:
        bands.append((start, height - 1))

    return bands


def crop_design_images(page_image):
    bands = horizontal_design_bands(page_image)
    crops = []

    if not bands:
        bbox = content_bbox(page_image)
        if bbox:
            bands = [(bbox[1], bbox[3])]

    for top, bottom in bands:
        panel = page_image.crop((0, max(0, top - 6), page_image.width, min(page_image.height, bottom + 7)))
        bbox = content_bbox(panel, background=(255, 255, 255), tolerance=16)
        if bbox:
            left, upper, right, lower = bbox
            panel = panel.crop(
                (
                    max(0, left - 8),
                    max(0, upper - 8),
                    min(panel.width, right + 8),
                    min(panel.height, lower + 8),
                )
            )
        crops.append(panel)

    return crops


def save_crop(image, output_path, quality):
    output_path.parent.mkdir(parents=True, exist_ok=True)
    image.save(output_path, "JPEG", quality=quality, optimize=True)


def unique_code(page_code, crops, crop_index):
    if len(crops) == 1 and re.search(r"[A-Z]{1,6}\d{2,}", page_code):
        return page_code
    return f"{page_code}-{crop_index}"


def extract_pdf(pdf_path, input_dir, output_dir, scale, quality):
    records = []
    category = category_label(pdf_path, input_dir)
    pdf_slug = safe_slug(pdf_path.stem)
    category_slug = safe_slug(category)

    with fitz.open(pdf_path) as document:
        for index in range(document.page_count):
            page_number = index + 1
            page = document[index]
            page_code = code_from_page(page, pdf_path.stem, page_number)
            if not page_code:
                continue

            page_image = render_page_to_image(page, scale)
            crops = crop_design_images(page_image) or [page_image]

            for crop_index, crop in enumerate(crops, start=1):
                code = unique_code(page_code, crops, crop_index)
                code_slug = safe_slug(code)
                file_name = f"{pdf_slug}-p{page_number:03d}-{crop_index:02d}-{code_slug}.jpg"
                image_path = output_dir / category_slug / file_name
                save_crop(crop, image_path, quality)

                records.append(
                    {
                        "code": code,
                        "category": category,
                        "image": "/" + image_path.relative_to(ROOT).as_posix(),
                        "sourcePdf": "/" + pdf_path.relative_to(ROOT).as_posix(),
                        "page": page_number,
                    }
                )

    return records


def parse_args():
    parser = argparse.ArgumentParser(
        description="Extract cropped embroidery design images from PDFs and create a JSON catalog."
    )
    parser.add_argument("--input", default=str(DEFAULT_DESIGN_DIR), help="Folder containing PDFs. Subfolders become categories.")
    parser.add_argument("--output", default=str(DEFAULT_OUTPUT_DIR), help="Folder where extracted JPG images will be saved.")
    parser.add_argument("--catalog", default=str(DEFAULT_CATALOG_PATH), help="JSON catalog output path.")
    parser.add_argument("--scale", type=float, default=1.35, help="PDF render scale. Higher means larger/sharper images.")
    parser.add_argument("--quality", type=int, default=86, help="JPG quality from 1 to 95.")
    parser.add_argument("--clean", action="store_true", help="Delete the output image folder before extracting.")
    return parser.parse_args()


def main():
    args = parse_args()
    if fitz is None or Image is None or ImageChops is None:
        raise RuntimeError(
            "Missing Python packages. Run: python -m pip install -r scripts/requirements-extract.txt"
        )

    input_dir = Path(args.input).resolve()
    output_dir = Path(args.output).resolve()
    catalog_path = Path(args.catalog).resolve()

    if not input_dir.exists():
        raise FileNotFoundError(f"Input folder not found: {input_dir}")

    if args.clean and output_dir.exists():
        shutil.rmtree(output_dir)

    pdfs = sorted(input_dir.rglob("*.pdf"))
    records = []
    for pdf_path in pdfs:
        print(f"Extracting {pdf_path.relative_to(input_dir)}...")
        records.extend(extract_pdf(pdf_path, input_dir, output_dir, args.scale, min(max(args.quality, 1), 95)))

    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    catalog_path.write_text(json.dumps(records, indent=2), encoding="utf-8")
    print(f"Extracted {len(records)} design images from {len(pdfs)} PDFs.")
    print(f"Images: {output_dir}")
    print(f"Catalog: {catalog_path}")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise
