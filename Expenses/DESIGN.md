---
name: Tailored Excellence
colors:
  surface: '#fbf9f1'
  surface-dim: '#dcdad2'
  surface-bright: '#fbf9f1'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f5f4ec'
  surface-container: '#f0eee6'
  surface-container-high: '#eae8e0'
  surface-container-highest: '#e4e3db'
  on-surface: '#1b1c17'
  on-surface-variant: '#424940'
  inverse-surface: '#30312c'
  inverse-on-surface: '#f3f1e9'
  outline: '#72796f'
  outline-variant: '#c2c9bd'
  surface-tint: '#40683e'
  primary: '#002104'
  on-primary: '#ffffff'
  primary-container: '#103713'
  on-primary-container: '#77a273'
  inverse-primary: '#a6d29f'
  secondary: '#426915'
  on-secondary: '#ffffff'
  secondary-container: '#bfee8b'
  on-secondary-container: '#466d1a'
  tertiary: '#1d1a14'
  on-tertiary: '#ffffff'
  tertiary-container: '#322f28'
  on-tertiary-container: '#9c968c'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#c1efba'
  primary-fixed-dim: '#a6d29f'
  on-primary-fixed: '#002204'
  on-primary-fixed-variant: '#294f28'
  secondary-fixed: '#c2f18e'
  secondary-fixed-dim: '#a7d475'
  on-secondary-fixed: '#0f2000'
  on-secondary-fixed-variant: '#2d5000'
  tertiary-fixed: '#e9e2d6'
  tertiary-fixed-dim: '#ccc6bb'
  on-tertiary-fixed: '#1e1b15'
  on-tertiary-fixed-variant: '#4a463e'
  background: '#fbf9f1'
  on-background: '#1b1c17'
  surface-variant: '#e4e3db'
typography:
  display-lg:
    fontFamily: Noto Serif
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Noto Serif
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.3'
  headline-lg-mobile:
    fontFamily: Noto Serif
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
  headline-md:
    fontFamily: Noto Serif
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.4'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: '1.4'
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1.2'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  container-padding: 32px
  gutter: 24px
  section-gap: 48px
  stack-sm: 12px
  stack-md: 20px
---

## Brand & Style
The design system embodies the intersection of artisanal craftsmanship and modern business efficiency. It is designed for a boutique management experience that feels as high-end as the garments being produced. The aesthetic is "Atelier Minimalist"—combining the structured, data-driven reliability of a modern SaaS platform with the warm, tactile elegance of a luxury tailoring house.

The UI evokes a sense of calm, focus, and prestige. It avoids the coldness of traditional enterprise software by using a warm, organic color palette and sophisticated serif headlines, ensuring the user feels like a curator rather than just an administrator.

## Colors
The palette is rooted in organic, earth-toned luxury. 
- **Primary (#103713):** A deep, "Heritage Green" used for primary branding, navigation backgrounds, and high-level headings. It represents stability and growth.
- **Secondary (#628B35):** A "Moss Highlight" used for primary actions, active states, and focus indicators. 
- **Tertiary/Borders (#E2DBD0):** A "Linen Beige" used for subtle dividers, input borders, and secondary button backgrounds.
- **Main Background (#FFFDF5):** An "Off-White Parchment" that reduces eye strain and provides a premium, non-digital feel compared to pure white.

For dark mode transitions, the "Heritage Green" becomes the background surface, and the "Linen Beige" is used for high-contrast typography.

## Typography
The typographic scale uses a pairing of **Noto Serif** and **Inter**. 
- **Noto Serif** is reserved for headings, page titles, and quote sections to inject an editorial, boutique feel. 
- **Inter** handles all functional UI elements, data points, and body copy to ensure maximum legibility and a modern SaaS character.

Large display titles should use tighter letter spacing to maintain a sophisticated "fashion magazine" look. Technical labels and metadata should use `label-sm` with a slight uppercase transform to differentiate them from prose.

## Layout & Spacing
This design system utilizes a **12-column fluid grid** for desktop layouts with a maximum content width of 1440px to maintain readability. 

- **Generous Breathing Room:** The layout prioritizes whitespace (negative space) to reflect a luxury experience. Gutters are set at 24px, and page margins at 32px for desktop.
- **Rhythmic Stacking:** Vertical spacing follows an 8px base unit. Component-level spacing (e.g., inside a card) uses 20px (`stack-md`), while internal element spacing (e.g., label to input) uses 12px (`stack-sm`).
- **Responsive Reflow:** On mobile, the 12-column grid collapses to a single column with 16px side margins. Large sections should utilize "Full Bleed" backgrounds to separate content areas.

## Elevation & Depth
Visual hierarchy is established through **Tonal Layering** and **Ambient Shadows**. 

1.  **Level 0 (Base):** Main background (#FFFDF5).
2.  **Level 1 (Cards/Surfaces):** Pure white (#FFFFFF) surfaces with a very soft, diffused shadow (4% opacity, 12px blur, 4px Y-offset) tinted with the Primary Green color.
3.  **Level 2 (Modals/Popovers):** Pure white surfaces with a more pronounced shadow (8% opacity, 24px blur) and a thin 1px border in Linen Beige (#E2DBD0).

Interactive elements should not use heavy shadows; instead, use subtle scale transforms (1.02x) and border-color transitions to signify depth changes.

## Shapes
The shape language is "Softly Architectural." By utilizing **Level 2 (0.5rem / 8px base)** roundedness, the UI feels approachable yet structured.

- **Standard Elements (Inputs, Buttons):** 8px corner radius.
- **Containers (Cards, Modals):** 16px (`rounded-lg`) corner radius to create a distinct frame for content.
- **Featured Elements:** Large promotional or image containers can use 24px (`rounded-xl`) to emphasize the "boutique" softness.

## Components

### Buttons
- **Primary:** Background #628B35, Text #FFFDF5, 8px radius. High-contrast hover (slightly darker green).
- **Secondary:** Background transparent, Border 1px #E2DBD0, Text #103713.
- **Ghost:** Text #103713, no border, used for low-priority actions.

### Data Tables
Tables are the heart of the management system. They should feature:
- **Headers:** `label-sm` in Primary Green (#103713) with a subtle bottom border in Linen Beige.
- **Rows:** Alternating subtle tints or simple 1px dividers.
- **Padding:** Vertical cell padding of 16px to maintain the "spacious" philosophy.

### Input Fields
- **Default:** White background, 1px border in #E2DBD0, 8px radius.
- **Focus State:** Border color shifts to #628B35 with a subtle 2px outer glow in the same color (20% opacity).

### Cards
- Always use a white background to pop against the off-white page background.
- Include a 16px corner radius and the Level 1 ambient shadow.
- Header sections within cards should use Noto Serif (Headline-md) for order names or customer titles.

### Chips/Tags
- Small, 4px rounded capsules.
- Status-based colors: "In Progress" (Light Beige background, Green text), "Completed" (Medium Green background, White text).