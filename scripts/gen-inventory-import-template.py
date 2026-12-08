"""Generate a static copy of the Inventory Import Template.

The ERP page now builds the template from live master data (real IDs) via
GET /api/catalog/inventory-import/template. This script only writes a plain
offline fallback for docs / direct downloads, so ID columns are empty.

Usage: python3 scripts/gen-inventory-import-template.py [extra output path ...]
"""

import shutil
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'templates' / 'Inventory_Import_Template.xlsx'

HEADER_FILL = PatternFill('solid', fgColor='1F4E78')
REQUIRED_FILL = PatternFill('solid', fgColor='C00000')
SAMPLE_FILL = PatternFill('solid', fgColor='FFF2CC')
WHITE_BOLD = Font(bold=True, color='FFFFFF')

# (header, required, width, text, description, example)
CATALOG_COLUMNS = [
    ('SKU', True, 18, True, 'Unique catalog / product SKU. Variants attach to this SKU.', 'IPHONE-DUO'),
    ('Product Name', True, 34, False, 'Base product name (not the sellable variant title).', 'iPhone Duo'),
    ('Description', False, 38, False, 'Short product description.', 'SAMPLE — delete before importing'),
    ('Long Description', False, 40, False, 'Long / marketing description.', ''),
    ('Category ID', False, 20, False, 'Category ID from Catalog → Classifications.', ''),
    ('Sub-Category ID', False, 22, False, 'Sub-Category ID from Catalog → Classifications.', ''),
    ('Brand ID', False, 18, False, 'Brand ID from Catalog → Classifications.', ''),
    ('Manufacturer', False, 20, False, 'Displayed manufacturer name.', ''),
    ('UOM ID', False, 14, False, 'Unit of measure ID.', ''),
    ('Pack Size ID', False, 16, False, 'Pack size ID.', ''),
    ('Tax Code ID', False, 20, False, 'VAT / tax code ID (not a percentage).', ''),
    ('Country of Origin ID', False, 20, False, 'Country ID from Catalog → Countries.', ''),
    ('Currency', False, 12, False, 'ISO currency code.', 'GBP'),
    ('Is Impulse', False, 12, False, 'Yes / No.', 'No'),
    ('Supplier SKU', False, 18, False, 'Supplier reference.', ''),
    ('Lead Time (days)', False, 14, False, 'Supplier lead time.', ''),
    ('Remarks', False, 26, False, 'Internal notes.', ''),
    ('HS Code', False, 16, False, 'Harmonized System trade code (not a barcode).', ''),
    ('Status', False, 14, False, 'Blank = active.', 'active'),
]

VARIANT_COLUMNS = [
    ('Warehouse ID', True, 22, False, 'REQUIRED for stock. Warehouse ID (first field on every sellable row).', ''),
    ('Catalog SKU', True, 18, True, 'Must match a Catalog sheet SKU (or an existing product).', 'IPHONE-DUO'),
    ('Variant SKU', False, 22, True, 'Sellable SKU. Blank = auto-generated from Catalog SKU + options.', 'IPHONE-DUO-256-BLK'),
    ('Variant Name', False, 26, False, 'Defaults to the option values.', '256GB Black'),
    ('Option1 Name', False, 14, False, 'e.g. Storage', 'Storage'),
    ('Option1 Value', False, 14, False, 'e.g. 256GB', '256GB'),
    ('Option2 Name', False, 14, False, 'e.g. Colour', 'Colour'),
    ('Option2 Value', False, 14, False, 'e.g. Black', 'Black'),
    ('Option3 Name', False, 14, False, 'Optional third option.', ''),
    ('Option3 Value', False, 14, False, 'Optional third option value.', ''),
    ('Barcode', False, 18, True, 'Primary barcode (digits as text).', '2000000001012'),
    ('Cost Price', False, 12, False, 'Unit cost. Falls back to the Catalog sheet default.', 420),
    ('Selling Price', False, 14, False, 'Unit selling price.', 799),
    ('Opening Quantity', False, 16, False, 'Stock on hand. Requires Warehouse ID.', 12),
    ('Weight', False, 12, False, 'Unit weight. Falls back to the Catalog sheet default.', ''),
    ('Weight Unit', False, 14, False, 'g / kg / lb / oz.', 'kg'),
    ('Length', False, 12, False, 'Package length.', ''),
    ('Width', False, 12, False, 'Package width.', ''),
    ('Height', False, 12, False, 'Package height.', ''),
    ('Dimension Unit', False, 16, False, 'cm / m / in / ft.', 'cm'),
    ('Status', False, 14, False, 'Blank = active.', 'active'),
]

CATALOG_SAMPLES = [
    ['IPHONE-DUO', 'iPhone Duo', 'SAMPLE — delete before importing', '', '', '', '', '', '', '', '', '', 'GBP', 'No', '', '', 'Sample catalog', '', 'active'],
    ['PIXEL-PRO', 'Pixel Pro', 'SAMPLE — delete before importing', '', '', '', '', '', '', '', '', '', 'GBP', 'No', '', '', 'Sample catalog', '', 'active'],
    ['CASE-CLEAR', 'Clear Case', 'SAMPLE — accessories', '', '', '', '', '', '', '', '', '', 'GBP', 'No', '', '', '', '', 'active'],
]

VARIANT_SAMPLES = [
    ['', 'IPHONE-DUO', 'IPHONE-DUO-256-BLK', '256GB Black', 'Storage', '256GB', 'Colour', 'Black', '', '', '2000000001012', 420, 799, 12, '', 'kg', '', '', '', '', 'active'],
    ['', 'IPHONE-DUO', 'IPHONE-DUO-256-SLV', '256GB Silver', 'Storage', '256GB', 'Colour', 'Silver', '', '', '2000000001029', 420, 799, 8, '', 'kg', '', '', '', '', 'active'],
    ['', 'PIXEL-PRO', 'PIXEL-PRO-128-OBS', '128GB Obsidian', 'Storage', '128GB', 'Colour', 'Obsidian', '', '', '2000000002019', 310, 649, 15, '', 'kg', '', '', '', '', 'active'],
]


def style_header(ws, columns):
    for col, (header, required, width, text_fmt, desc, _) in enumerate(columns, start=1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = WHITE_BOLD
        cell.fill = REQUIRED_FILL if required else HEADER_FILL
        cell.alignment = Alignment(wrap_text=True, vertical='center')
        cell.comment = Comment(f"{'REQUIRED' if required else 'Optional'}. {desc}", 'Zaam ERP', width=320, height=120)
        ws.column_dimensions[cell.column_letter].width = width
    ws.row_dimensions[1].height = 32
    ws.freeze_panes = 'B2'


def write_samples(ws, columns, samples):
    for r, values in enumerate(samples, start=2):
        for col, value in enumerate(values, start=1):
            cell = ws.cell(row=r, column=col, value=None if value == '' else value)
            cell.fill = SAMPLE_FILL
            if columns[col - 1][3]:
                cell.number_format = '@'
    for col, spec in enumerate(columns, start=1):
        if spec[3]:
            letter = ws.cell(row=1, column=col).column_letter
            for r in range(len(samples) + 2, 501):
                ws[f'{letter}{r}'].number_format = '@'


def add_list_validation(ws, columns, header, values):
    headers = [c[0] for c in columns]
    if header not in headers:
        return
    letter = ws.cell(row=1, column=headers.index(header) + 1).column_letter
    dv = DataValidation(type='list', formula1='"' + ','.join(values) + '"', allow_blank=True)
    dv.add(f'{letter}2:{letter}1000')
    ws.add_data_validation(dv)


def build() -> Workbook:
    wb = Workbook()

    catalog = wb.active
    catalog.title = 'Catalog'
    style_header(catalog, CATALOG_COLUMNS)
    write_samples(catalog, CATALOG_COLUMNS, CATALOG_SAMPLES)
    add_list_validation(catalog, CATALOG_COLUMNS, 'Status', ['active', 'inactive', 'discontinued'])
    add_list_validation(catalog, CATALOG_COLUMNS, 'Currency', ['GBP', 'USD', 'EUR', 'AED', 'SAR', 'PKR', 'INR'])
    add_list_validation(catalog, CATALOG_COLUMNS, 'Is Impulse', ['Yes', 'No'])

    variant = wb.create_sheet('Variant')
    style_header(variant, VARIANT_COLUMNS)
    write_samples(variant, VARIANT_COLUMNS, VARIANT_SAMPLES)
    add_list_validation(variant, VARIANT_COLUMNS, 'Status', ['active', 'inactive', 'discontinued'])
    add_list_validation(variant, VARIANT_COLUMNS, 'Weight Unit', ['g', 'kg', 'lb', 'oz'])
    add_list_validation(variant, VARIANT_COLUMNS, 'Dimension Unit', ['cm', 'm', 'in', 'ft'])

    ins = wb.create_sheet('Instructions')
    ins.column_dimensions['A'].width = 26
    ins.column_dimensions['B'].width = 12
    ins.column_dimensions['C'].width = 100

    rows = [
        ['ZAAM INVENTORY IMPORT TEMPLATE', '', 'Generate the real template from Catalog → Inventory Import so every ID matches your organisation.'],
        [],
        ['How to use', '', ''],
        ['1', '', 'Fill the Catalog sheet first, then the Variant sheet.'],
        ['2', '', 'Warehouse ID is required on every Variant row that carries stock.'],
        ['3', '', 'Pick Category / Sub-Category / Brand / UOM / Pack Size / Tax Code / Country / Warehouse IDs from the in-app template dropdowns.'],
        ['4', '', 'Variant SKU is optional — blank values are generated from Catalog SKU + options.'],
        ['5', '', 'Bin, rack, reorder level and reorder quantity are no longer part of import. Stock is per warehouse only.'],
        ['6', '', 'Delete the yellow SAMPLE rows before importing.'],
        ['7', '', 'Dates are UK day/month: dd/mm/yyyy.'],
        [],
        ['Catalog columns', 'Required', 'Description'],
    ]
    for row in rows:
        ins.append(row)
    for header, required, _, _, desc, _ in CATALOG_COLUMNS:
        ins.append([header, 'Yes' if required else 'No', desc])
    ins.append([])
    ins.append(['Variant columns', 'Required', 'Description'])
    for header, required, _, _, desc, _ in VARIANT_COLUMNS:
        ins.append([header, 'Yes' if required else 'No', desc])
    ins['A1'].font = Font(bold=True, size=14)
    ins['A3'].font = Font(bold=True)
    return wb


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    build().save(OUT)
    print(f'Wrote {OUT}')
    for extra in sys.argv[1:]:
        shutil.copyfile(OUT, extra)
        print(f'Copied to {extra}')


if __name__ == '__main__':
    main()
