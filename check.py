import zipfile
import xml.etree.ElementTree as ET

def get_sheets(xlsx_path):
    try:
        with zipfile.ZipFile(xlsx_path, 'r') as z:
            workbook_xml = z.read('xl/workbook.xml')
            root = ET.fromstring(workbook_xml)
            ns = {'ns': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
            sheets = root.find('ns:sheets', ns)
            return [sheet.attrib['name'] for sheet in sheets.findall('ns:sheet', ns)]
    except Exception as e:
        return str(e)

with open('sheets_out.txt', 'w', encoding='utf-8') as f:
    f.write("File 1 Sheets (التنفيذ):\n")
    for s in get_sheets('الخطة_التشغيلية_2026_التنفيذ.xlsx'):
        f.write(f"  - {s}\n")
    f.write("\nFile 2 Sheets (معدلة نهائية 2):\n")
    for s in get_sheets('الخطة_التشغيلية_2026_معدلة_نهائية_2.xlsx'):
        f.write(f"  - {s}\n")
