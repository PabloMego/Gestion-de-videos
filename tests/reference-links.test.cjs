const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const links = require('../dist-electron/referenceLinks.js')

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kono-links-'))
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }))
  const root = path.join(temp, 'workspace')
  const client = path.join(root, '1.Cliente ficticio')
  const video = path.join(client, 'Videos', '01.Prueba')
  const second = path.join(client, 'Videos', '02.Prueba')
  const outside = path.join(temp, 'outside')
  for (const dir of [video, second, outside]) fs.mkdirSync(dir, { recursive: true })
  return { root, client, video, second, outside }
}

test('guarda, conserva timestamps y separa proyecto y cliente sin descargar archivos', t => {
  const {root, client, video, second} = fixture(t)
  assert.deepEqual(links.listReferenceLinks(root, video), [])
  assert.equal(fs.existsSync(path.join(video, 'Referencias')), false)
  const url = 'https://youtu.be/example?t=120#fragment'
  const saved = links.addReferenceLink(root, video, {url, title:'Estilo', note:'02:00'})
  assert.equal(saved.url, url)
  assert.deepEqual(links.listReferenceLinks(root, video), [saved])
  assert.deepEqual(links.listReferenceLinks(root, client), [])
  assert.deepEqual(links.listReferenceLinks(root, second), [])
  assert.deepEqual(fs.readdirSync(path.join(video, 'Referencias')), ['enlaces-kono.json'])
  assert.throws(() => links.addReferenceLink(root, video, {url}), /ya está guardado/)
  links.addReferenceLink(root, video, {url:'https://youtu.be/example?t=121'})
  fs.writeFileSync(path.join(video, 'Referencias', 'original.mp4'), 'fixture')
  links.removeReferenceLink(root, video, saved.id)
  assert.equal(links.listReferenceLinks(root, video).length, 1)
  assert.equal(fs.readFileSync(path.join(video, 'Referencias', 'original.mp4'), 'utf8'), 'fixture')
})

test('rechaza protocolos no admitidos, credenciales, controles, y URLs vacías', t => {
  const {root, video} = fixture(t)
  for (const url of ['', 'http://example.com', 'javascript:alert(1)', 'file:///C:/Windows', 'data:text/plain,foo', 'https://user:pass@example.com', 'https:///example.com', 'https://example.com\\foo', 'https://exam\nple.com']) {
    assert.throws(() => links.addReferenceLink(root, video, {url}), /HTTPS/)
  }
  assert.equal(fs.existsSync(path.join(video, 'Referencias')), false)
})

test('lee accesos directos HTTPS sin ejecutarlos ni borrarlos y evita duplicados', t => {
  const {root, video} = fixture(t)
  const dir = path.join(video, 'Referencias')
  fs.mkdirSync(dir)
  const shortcut = path.join(dir,'ejemplo.url')
  const content = '[InternetShortcut]\r\nURL=https://example.com/video?t=7\r\n'
  fs.writeFileSync(shortcut, content)
  fs.writeFileSync(path.join(dir,'unsafe.url'), '[InternetShortcut]\nURL=file:///C:/Windows')
  fs.writeFileSync(path.join(dir,'other.url'), '[Other]\nURL=https://example.org')
  const items = links.listReferenceLinks(root, video)
  assert.equal(items.length, 1)
  assert.equal(items[0].source, 'shortcut')
  assert.throws(() => links.addReferenceLink(root,video,{url:items[0].url}), /ya está guardado/)
  assert.throws(() => links.removeReferenceLink(root,video,items[0].id), /se conservan/)
  assert.equal(fs.readFileSync(shortcut,'utf8'), content)
})

test('rechaza rutas fuera del workspace, rutas arbitrarias y traversal', t => {
  const {root, video, outside} = fixture(t)
  for (const target of [root, outside, video + path.sep + '..' + path.sep + '01.Prueba']) {
    assert.throws(() => links.addReferenceLink(root,target,{url:'https://example.com'}))
  }
  const arbitrary = path.join(video, 'Materiales')
  fs.mkdirSync(arbitrary)
  assert.throws(() => links.listReferenceLinks(root,arbitrary))
  assert.equal(fs.existsSync(path.join(outside,'Referencias')), false)
})

test('rechaza junctions/symlinks de proyectos, Referencias y metadatos', t => {
  const {root, client, video, outside} = fixture(t)
  const junction = process.platform === 'win32' ? 'junction' : 'dir'
  fs.symlinkSync(outside, path.join(client,'Videos','Enlace'), junction)
  assert.throws(() => links.listReferenceLinks(root,path.join(client,'Videos','Enlace')))
  fs.symlinkSync(outside,path.join(video,'Referencias'),junction)
  assert.throws(() => links.addReferenceLink(root,video,{url:'https://example.com'}))
  assert.equal(fs.existsSync(path.join(outside,'enlaces-kono.json')),false)
  const refs = path.join(client,'Referencias')
  fs.mkdirSync(refs)
  fs.symlinkSync(outside,path.join(refs,'enlaces-kono.json'),junction)
  assert.throws(() => links.listReferenceLinks(root,client))
})

test('no reemplaza metadatos previos ilegibles o de otro formato', t => {
  const {root, video} = fixture(t)
  const dir = path.join(video,'Referencias')
  fs.mkdirSync(dir)
  const file = path.join(dir,'enlaces-kono.json')
  fs.writeFileSync(file, '{"original":true}')
  assert.throws(() => links.addReferenceLink(root,video,{url:'https://example.com'}))
  assert.equal(fs.readFileSync(file,'utf8'), '{"original":true}')
})

test('motion reference area is isolated per client and retains saved YouTube timestamps', t => {
  const {root, client, video} = fixture(t)
  const motion=path.join(client,'Motion Graphics')
  fs.mkdirSync(motion)
  const url='https://youtu.be/9Qi8gtKJS2c?t=120'
  const saved=links.addReferenceLink(root,motion,{url,title:'Motion QA'})
  assert.deepEqual(links.listReferenceLinks(root,motion),[saved])
  assert.deepEqual(links.listReferenceLinks(root,video),[])
  assert.deepEqual(links.listReferenceLinks(root,client),[])
  links.removeReferenceLink(root,motion,saved.id)
  assert.deepEqual(links.listReferenceLinks(root,motion),[])
})

test('clasifica enlaces heredados al leerlos y conserva enlaces ambiguos y campos JSON', t => {
  const {root, video} = fixture(t)
  const dir = path.join(video, 'Referencias')
  fs.mkdirSync(dir)
  const file = path.join(dir, 'enlaces-kono.json')
  const urls = ['https://youtu.be/9Qi8gtKJS2c?t=120', 'https://gofile.io/d/demo', 'https://drive.google.com/file/d/demo/view', 'https://example.test/entrega']
  const original = JSON.stringify({ version: 1, preserved: true, links: urls.map((url, i) => ({
    id: `00000000-0000-0000-0000-00000000000${i}`, url, createdAt: i, title: 'Título', note: 'Nota', extra: i,
  })) })
  fs.writeFileSync(file, original)
  fs.writeFileSync(path.join(dir, 'Descarga.url'), '[InternetShortcut]\nURL=https://we.tl/t-demo')
  const rows = links.listReferenceLinks(root, video)
  assert.deepEqual(urls.map(url => rows.find(row => row.url === url).category), ['video', 'download', 'download', 'unclassified'])
  assert.equal(rows.find(row => row.source === 'shortcut').category, 'download')
  assert.equal(fs.readFileSync(file, 'utf8'), original)
  const ambiguous = rows.find(row => row.category === 'unclassified')
  links.categorizeReferenceLink(root, video, ambiguous.id, 'download')
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(saved.preserved, true)
  assert.equal(saved.links.length, 4)
  assert.equal(saved.links[3].extra, 3)
  assert.equal(saved.links[3].category, 'download')
  assert.equal(links.listReferenceLinks(root, video).find(row => row.id === ambiguous.id).category, 'download')
  assert.throws(() => links.addReferenceLink(root, video, { url: 'https://gofile.io/d/other', category: 'video' }), /Enlaces de descarga/)
  assert.throws(() => links.addReferenceLink(root, video, { url: 'https://youtu.be/another', category: 'download' }), /Referencias audiovisuales/)
  const added = links.addReferenceLink(root, video, { url: 'https://example.test/otro', category: 'video' })
  assert.equal(added.category, 'video')
})
