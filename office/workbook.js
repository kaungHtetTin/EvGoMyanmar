// One offline OOXML sheet. Text is always an inline string, never a formula.
const Workbook = (() => {
  const enc = new TextEncoder()
  const le = (n, size = 4) => Uint8Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255)
  const word = (n) => le(n, 2)
  const crc = Uint32Array.from({ length: 256 }, (_, v) => {
    for (let i = 0; i < 8; i++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
    return v
  })
  function zip(files) {
    let offset = 0
    const local = [],
      index = []
    for (const [name, xml] of Object.entries(files)) {
      const path = enc.encode(name),
        data = enc.encode(xml)
      let check = -1
      for (const b of data) check = (check >>> 8) ^ crc[(check ^ b) & 255]
      const attrs = [
        word(20),
        word(0),
        word(0),
        word(0),
        word(33),
        le(~check),
        le(data.length),
        le(data.length),
        word(path.length),
        word(0),
      ]
      local.push(le(0x04034b50), ...attrs, path, data)
      index.push(le(0x02014b50), word(20), ...attrs, word(0), word(0), word(0), le(0), le(offset), path)
      offset += 30 + path.length + data.length
    }
    const count = Object.keys(files).length
    return new Blob(
      [
        ...local,
        ...index,
        le(0x06054b50),
        le(0),
        word(count),
        word(count),
        le(index.reduce((a, b) => a + b.length, 0)),
        le(offset),
        word(0),
      ],
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    )
  }
  function build(rows) {
    const ns = 'http://schemas.openxmlformats.org/',
      rel = ns + 'officeDocument/2006/relationships',
      sheet = ns + 'spreadsheetml/2006/main'
    const link = (type, path) =>
      `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${path}"/></Relationships>`
    const cell = (v) =>
      typeof v === 'number'
        ? '<c><v>' + v + '</v></c>'
        : '<c t="inlineStr"><is><t xml:space="preserve">' +
          esc(v).replace(/[\x00-\x08\x0b-\x1f]/g, '') +
          '</t></is></c>'
    return zip({
      '[Content_Types].xml': `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      '_rels/.rels': link('officeDocument', 'xl/workbook.xml'),
      'xl/workbook.xml': `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="EV GO" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': link('worksheet', 'worksheets/sheet1.xml'),
      'xl/worksheets/sheet1.xml': `<worksheet xmlns="${sheet}"><cols><col min="1" max="20" width="23" customWidth="1"/></cols><sheetData>${rows.map((r) => '<row>' + r.map(cell).join('') + '</row>').join('')}</sheetData></worksheet>`,
    })
  }
  function download(name, rows, excel) {
    const quote = (x) =>
      typeof x === 'number'
        ? x
        : '"' +
          String(x)
            .replace(/^([\s]*[=+@-])/, "'$1")
            .replaceAll('"', '""') +
          '"'
    const file = excel
      ? build(rows)
      : new Blob(['\ufeff' + rows.map((r) => r.map(quote).join(',')).join('\r\n')], {
          type: 'text/csv;charset=utf-8',
        })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = name + (excel ? '.xlsx' : '.csv')
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  return { download }
})()
