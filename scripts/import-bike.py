"""Convert the Bike workbook to the app's local seed data."""
import json
import posixpath
import re
import sys
from datetime import timedelta, date
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

source = ZipFile(sys.argv[1])


def xml(path):
    root = ET.fromstring(source.read(path))
    for node in root.iter():
        node.tag = node.tag.split('}')[-1]
    return root


def words(node):
    return ''.join(child.text or '' for child in node.iter('t'))


strings = [words(node) for node in xml('xl/sharedStrings.xml')]
relations = {node.get('Id'): node.get('Target') for node in xml('xl/_rels/workbook.xml.rels')}
sheets = {}
diagrams = {}
ride_images = {}
reference_names = ['TERMINOLOGIES', 'FRAME', 'BRAKE', 'HUB', 'WHEEL', 'CHAIN', 'HEADSET', 'ZERO FRICTION']


def related_path(path, element):
    directory, filename = posixpath.split(path)
    rels = xml(f'{directory}/_rels/{filename}.rels')
    link = next(value for key, value in element.attrib.items() if key.endswith(('}id', '}embed')))
    target = next(rel.get('Target') for rel in rels if rel.get('Id') == link)
    return target.lstrip('/') if target.startswith('/') else posixpath.normpath(f'{directory}/{target}')


def drawing_images(sheet_path, drawing):
    drawing_path = related_path(sheet_path, drawing)
    for anchor in xml(drawing_path):
        for image in anchor.iter('blip'):
            if any(key.endswith('}embed') for key in image.attrib):
                yield anchor, related_path(drawing_path, image)


def write_image(media, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(source.read(media))
    return destination.as_posix()

for sheet in xml('xl/workbook.xml').iter('sheet'):
    target = relations[sheet.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')]
    path = target.lstrip('/') if target.startswith('/') else 'xl/' + target
    root = xml(path)
    rows = {}
    for row in root.iter('row'):
        values = {}
        for cell in row:
            value = cell.findtext('v')
            kind = cell.get('t')
            if kind == 's' and value is not None:
                value = strings[int(value)]
            elif kind == 'inlineStr':
                value = words(cell)
            elif kind == 'n' and value is not None:
                value = float(value)
            if value is not None and str(value).strip():
                values[re.match('[A-Z]+', cell.get('r')).group()] = value
        if values:
            rows[int(row.get('r'))] = values
    name = sheet.get('name')
    sheets[name] = rows
    drawing = root.find('drawing')
    if drawing is None:
        continue
    if name in reference_names:
        diagrams[name] = [write_image(media, Path('diagrams') / posixpath.basename(media))
                          for _, media in drawing_images(path, drawing)]
    if name == 'RIDE HISTORY':
        for anchor, media in drawing_images(path, drawing):
            row = int(anchor.findtext('from/row', '-1')) + 1
            if anchor.findtext('from/col') != '5' or not rows.get(row, {}).get('C') or rows[row].get('D') is None:
                continue
            name = f'row-{row}-{posixpath.basename(media)}'
            photo_path = write_image(media, Path('diagrams/ride-photos') / name)
            ride_images.setdefault(row, []).append(photo_path)


def day(value):
    return (date(1899, 12, 30) + timedelta(days=int(float(value)))).isoformat()


def number(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


parts = []
for index, row in sheets['ASSEMBLY LIST'].items():
    if 2 <= index <= 37 and row.get('A'):
        parts.append(dict(id=index, name=row['A'], model=row.get('B', ''), specs=row.get('C', ''),
                          links=row.get('D', ''), weight=number(row.get('E')), cost=number(row.get('F')),
                          note=row.get('G', '')))
for part in parts:
    for start, end, fields in [(2, 3, ['weight','cost']), (4, 7, ['weight','cost']),
                               (8, 9, ['cost']), (15, 20, ['cost']), (28, 29, ['weight','cost']),
                               (30, 31, ['weight','cost'])]:
        if part['id'] == start:
            part['bundle'] = dict(end=end, fields=fields)

rides = [dict(id=str(i), bike='Brompton G Line', date=day(r['C']), distance=float(r['D']), note=r.get('E',''), photos=ride_images.get(i, []))
         for i, r in sheets['RIDE HISTORY'].items() if r.get('C') and r.get('D') is not None]
trip = sheets['GUILIN TRIP']
days = [dict(date=day(trip[i]['B']), transport=trip[i].get('C',''), route=trip[i].get('D',''),
             details=trip[i].get('E',''), distance=trip[i].get('F',''), overnight=trip[i].get('G',''))
        for i in range(5, 10)]
packing = []
category = 'Bike tools & spares'
for i, r in trip.items():
    if i <= 12 or not r.get('C'):
        continue
    category = r.get('B', category)
    packing.append(dict(id=str(i), item=r['C'], bag=r.get('D',''), category=category, packed=r.get('E') == '*'))

tutorials = []
topic = ''
for i, r in sheets['INTALLATION TUTORIAL'].items():
    if i > 2:
        topic = r.get('B', topic)
        if r.get('C'):
            tutorials.append([topic, r['C'], r.get('D','')])

reference = {}
for name in reference_names:
    reference[name] = list(sheets[name].values())

data = dict(parts=parts, rides=rides, days=days, packing=packing, tutorials=tutorials,
            reference=reference, diagrams=diagrams, tripOverview=trip[5].get('H',''))
Path('seed.js').write_text('window.BIKE_DATA = ' + json.dumps(data, ensure_ascii=False, indent=2) + ';\n')
