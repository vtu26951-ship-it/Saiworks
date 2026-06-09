# InfinityFree PHP Deployment

This version keeps the frontend as static HTML/CSS/JS and adds a PHP backend in `api/`.

## 1. Prepare The Design Folder

InfinityFree cannot reliably run the Python PDF extractor. Extract designs locally first:

```powershell
python -m pip install -r scripts\requirements-extract.txt
python scripts\extract-design-pdfs.py --clean
```

Upload these generated items with the site:

- `assets/design-extracted/`
- `assets/design-folder-data.json`
- `Design/` if you also want to keep the original PDFs online

## 2. Create The MySQL Database

In InfinityFree control panel:

1. Open MySQL Databases.
2. Create a database.
3. Open phpMyAdmin.
4. Import `database/infinityfree-import.sql`.

Do not import `database/schema.sql` on InfinityFree because it contains `CREATE DATABASE` and `USE`.

## 3. Configure PHP

Copy:

```text
api/config.example.php
```

to:

```text
api/config.php
```

Then edit the database values from InfinityFree:

```php
'db_host' => 'sqlXXX.infinityfree.com',
'db_name' => 'if0_XXXXXXX_stitch_atelier',
'db_user' => 'if0_XXXXXXX',
'db_pass' => 'your_database_password',
'jwt_secret' => 'use-a-long-random-secret-at-least-32-characters',
'admin_invite_code' => '2005',
```

## 4. Upload Files

Upload the project contents to InfinityFree `htdocs`.

Important files/folders:

- `.htaccess`
- `api/`
- `assets/`
- `stitch_design/`
- `stitch_order_dashboard/`
- `stitch_working_count/`
- `stitch_business_ledger/`
- `stitch_expenses/`
- `stitch_history_analytics/`
- `stitch_design_catalog/`
- `stitch_real_design_info/`
- `stitch_customer_details/`
- `login.html`
- `signup.html`
- `index.html`
- `100/`
- `uploads/`
- `designs/`
- `Design/`

You do not need to upload:

- `node_modules/`
- `.env`
- `.codex-pydeps/`
- `server.js`
- `package.json`
- `package-lock.json`

## 5. Test

Open:

```text
https://yourdomain/stitch_design/code.html
```

Then create an admin account using your admin invite code.

## Notes

- PDF upload on hosting saves the PDF only. Run extraction locally and upload the generated images/catalog again.
- InfinityFree upload limits may block large PDFs and large image batches. If upload fails, use smaller batches.
- PHP handles the same `/api/...` URLs as the Node backend, so the frontend can stay mostly unchanged.
