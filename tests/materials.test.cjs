const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createLibraryFolder, listMaterials, materialOpenPath, materialResponse } = require('../dist-electron/materials.js')
const { importMaterials } = require('../dist-electron/materialImport.js')
const { createMotion, previewMotionVersion, reserveMotionVersion } = require('../dist-electron/production.js')

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kono-material-'))
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }))
  const root = path.join(temp, 'workspace')
  const client = '1.Fictício'
  const project = '01.Edición'
  const location = { kind: 'project', client, project }
  const projectDir = path.join(root, client, 'Videos', project)
  const outside = path.join(temp, 'fuera')
  const folder = ['Part 2', 'Música & # efectos']
  for (const dir of [path.join(projectDir, ...folder), path.join(projectDir, 'Part 10'), outside]) {
    fs.mkdirSync(dir, { recursive: true })
  }
  const request = (parts, options) => new Request('kono-media://material/?' + new URLSearchParams({
    location: JSON.stringify(location), parts: JSON.stringify(parts),
  }), options)
  return { root, location, projectDir, outside, folder, request }
}

test('navega carpetas reales, conserva nombres y abre sólo tipos permitidos', t => {
  const { root, location, projectDir, folder } = fixture(t)
  const files = ['música #1.wav', 'imágen.png', 'vídeo.mp4', 'notas.srt', 'acceso.lnk', 'script.exe']
  const dir = path.join(projectDir, ...folder)
  for (const file of files) fs.writeFileSync(path.join(dir, file), 'ficticio')
  fs.mkdirSync(path.join(projectDir, 'Referencias'))
  fs.writeFileSync(path.join(projectDir, 'produccion-kono.json'), '{}')
  assert.deepEqual(listMaterials(root, location, []).map(row => row.name), ['Part 2', 'Part 10'])
  const entries = listMaterials(root, location, folder)
  assert.equal(entries.length, files.length)
  assert.equal(entries.find(row => row.name === files[0]).kind, 'audio')
  assert.equal(entries.find(row => row.name === files[1]).preview, true)
  assert.equal(materialOpenPath(root, location, folder, true), dir)
  assert.equal(materialOpenPath(root, location, [...folder, files[3]], false), path.join(dir, files[3]))
  for (const file of files.slice(4)) {
    assert.throws(() => materialOpenPath(root, location, [...folder, file], false), /no se puede abrir/)
  }
})

test('evita rutas fuera del proyecto, junctions y enlaces duros', t => {
  const { root, location, projectDir, outside, request } = fixture(t)
  const file = path.join(outside, 'externo.wav')
  fs.writeFileSync(file, 'externo')
  fs.symlinkSync(outside, path.join(projectDir, 'Enlace'), process.platform === 'win32' ? 'junction' : 'dir')
  fs.linkSync(file, path.join(projectDir, 'duro.wav'))
  for (const parts of [['..'], [outside], ['Part 2/..'], ['Enlace', 'externo.wav'], ['duro.wav'], ['datos.wav:ads']]) {
    assert.throws(() => materialOpenPath(root, location, parts, false))
    assert.equal(materialResponse(root, request(parts)).status, 404)
  }
  assert.deepEqual(listMaterials(root, location, []).map(row => row.name), ['Part 2', 'Part 10'])
  assert.throws(() => listMaterials(root, { ...location, project: '..' }, []))
})

test('sirve rangos de un archivo grande y limita la carga de imágenes de la cuadrícula', async t => {
  const { root, location, projectDir, folder, request } = fixture(t)
  const name = 'grabación & #1.mp4'
  const image = 'imagen pesada.png'
  const size = 320 * 1024 * 1024
  for (const [file, length] of [[name, size], [image, 13 * 1024 * 1024]]) {
    const target = path.join(projectDir, ...folder, file)
    fs.writeFileSync(target, 'kono')
    fs.truncateSync(target, length)
  }
  const parts = [...folder, name]
  const head = materialResponse(root, request(parts, { method: 'HEAD' }))
  assert.equal(head.headers.get('content-length'), String(size))
  assert.equal(head.body, null)
  const response = materialResponse(root, request(parts, { headers: { Range: 'bytes=0-3' } }))
  assert.equal(response.status, 206)
  assert.equal(response.headers.get('content-range'), `bytes 0-3/${size}`)
  assert.equal(await response.text(), 'kono')
  const tail = materialResponse(root, request(parts, { headers: { Range: 'bytes=-5' } }))
  assert.equal(tail.headers.get('content-length'), '5')
  assert.equal((await tail.arrayBuffer()).byteLength, 5)
  assert.equal(materialResponse(root, request([...folder, image])).status, 404)
  const entry = listMaterials(root, location, folder).find(row => row.name === image)
  assert.equal(entry.preview, false)
  assert.equal(entry.canOpen, true)
})

test('copia archivos grandes y carpetas acentuadas sin sustituir ni borrar el original', async t => {
  const { root, location, projectDir, outside, folder } = fixture(t)
  const source = path.join(outside, 'Colección n.º 2')
  const name = 'acción #1.wav'
  const size = 72 * 1024 * 1024
  fs.mkdirSync(source)
  fs.mkdirSync(path.join(source, 'Subcarpeta vacía'))
  fs.writeFileSync(path.join(source, name), 'kono')
  fs.truncateSync(path.join(source, name), size)
  const events = []
  const first = await importMaterials(root, location, folder, [source], 'transferencia', event => events.push(event))
  assert.deepEqual(first, { copied: 1, duplicates: [], failed: [] })
  const target = path.join(projectDir, ...folder, path.basename(source))
  assert.equal(fs.statSync(path.join(target, name)).size, size)
  assert.ok(fs.statSync(path.join(target, 'Subcarpeta vacía')).isDirectory())
  assert.equal(fs.statSync(path.join(source, name)).size, size)
  assert.equal(events.at(-1).bytes, size)
  assert.equal(events.at(-1).id, 'transferencia')
  fs.writeFileSync(path.join(target, name), 'versión independiente')
  const second = await importMaterials(root, location, folder, [source], 'reintento', () => {})
  assert.deepEqual(second, { copied: 0, duplicates: [path.basename(source)], failed: [] })
  assert.equal(fs.readFileSync(path.join(target, name), 'utf8'), 'versión independiente')
})

test('copia en Motion Graphics y revierte una carpeta con un enlace no permitido', async t => {
  const { root, location, outside } = fixture(t)
  const motion = { kind: 'motionReferences', client: location.client, scope: 'Videos', name: location.project }
  const area = path.join(root, location.client, 'Motion Graphics', 'Referencias Motion', 'Videos', location.project)
  assert.equal(fs.existsSync(area), false)
  assert.deepEqual(listMaterials(root, motion, []), [])
  const file = path.join(outside, 'diseño.pdf')
  const folder = path.join(outside, 'Carpeta')
  fs.writeFileSync(file, 'fixture')
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'imagen.png'), 'fixture')
  fs.symlinkSync(area, path.join(folder, 'enlace'), process.platform === 'win32' ? 'junction' : 'dir')
  const result = await importMaterials(root, motion, [], [file, folder], 'motion', () => {})
  assert.deepEqual(result, { copied: 1, duplicates: [], failed: ['Carpeta'] })
  assert.deepEqual(listMaterials(root, motion, []).map(row => row.name), ['diseño.pdf'])
  assert.equal(fs.readFileSync(file, 'utf8'), 'fixture')
  assert.ok(fs.existsSync(path.join(folder, 'enlace')))
  await assert.rejects(() => importMaterials(root, motion, ['..'], [file], 'invalid', () => {}))
})

test('la biblioteca conserva sus propios recursos fuera de clientes y referencias', async t => {
  const { root, location, projectDir, outside } = fixture(t)
  const library = { kind: 'library' }
  const area = path.join(path.dirname(root), 'Recursos')
  assert.equal(fs.existsSync(area), false)
  assert.deepEqual(listMaterials(root, library, []).map(row => row.name), ['Efectos de sonido', 'Imágenes', 'Música', 'Vídeos'])
  createLibraryFolder(root, ['Vídeos'], 'Edición ñ')
  assert.throws(() => createLibraryFolder(root, ['Vídeos'], 'Edición ñ'), /EEXIST/)
  assert.throws(() => createLibraryFolder(root, [], '../Clientes'))
  const file = path.join(outside, 'Recurso global.mp4')
  fs.writeFileSync(file, 'fixture')
  await importMaterials(root, library, ['Vídeos', 'Edición ñ'], [file], 'library', () => {})
  assert.equal(materialOpenPath(root, library, ['Vídeos', 'Edición ñ', 'Recurso global.mp4'], false), path.join(area, 'Vídeos', 'Edición ñ', 'Recurso global.mp4'))
  assert.ok(!fs.existsSync(path.join(projectDir, 'Recurso global.mp4')))
  assert.deepEqual(listMaterials(root, { kind: 'motionReferences', client: location.client, scope: 'Videos', name: location.project }, []), [])
  assert.deepEqual(listMaterials(root, library, []).map(row => row.name), ['Efectos de sonido', 'Imágenes', 'Música', 'Vídeos'])
  assert.equal(fs.readFileSync(file, 'utf8'), 'fixture')
})

test('expone solamente vídeos de la versión elegida y excluye renders de las peticiones', async t => {
  const { root, location } = fixture(t)
  const client = path.join(root, location.client)
  const motion = createMotion(client, 'Intro', 'Prueba', 'Otro', { resolution: '1920x1080', fps: 30, format: 'MP4', alpha: false })
  const version = reserveMotionVersion(client, 'Cliente ficticio', motion.id, '')
  const render = path.join(version.destination, 'Render final ñ.mp4')
  fs.writeFileSync(render, 'fixture')
  fs.writeFileSync(path.join(version.destination, 'otro.png'), 'fixture')
  const renders = { kind: 'motionRenders', client: location.client, motion: motion.id, version: version.version }
  assert.deepEqual(listMaterials(root, renders, []).map(row => row.name), [path.basename(render)])
  assert.equal(materialOpenPath(root, renders, [], true), version.destination)
  assert.equal(materialOpenPath(root, renders, [path.basename(render)], false), render)
  assert.throws(() => materialOpenPath(root, renders, ['otro.png'], false))
  assert.throws(() => listMaterials(root, { ...renders, version: '..' }, []))
  await assert.rejects(() => importMaterials(root, renders, [], [render], 'render', () => {}), /solo lectura/)
  assert.ok(!previewMotionVersion(client, 'Cliente ficticio', motion.id, '').prompt.includes(path.basename(render)))
  assert.equal(fs.readFileSync(render, 'utf8'), 'fixture')
})
