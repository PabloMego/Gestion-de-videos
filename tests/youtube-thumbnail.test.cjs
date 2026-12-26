const {test} = require('node:test')
const assert = require('node:assert/strict')
const {youtubeThumbnailUrl} = require('../dist-electron/youtubeThumbnail.js')
test('YouTube standard, shorts, live, embed and timestamped references use the real public thumbnail', () => {
  const id='9Qi8gtKJS2c'
  for (const url of [
    'https://www.youtube.com/watch?v='+id+'&t=120',
    'https://youtu.be/'+id+'?t=2',
    'https://m.youtube.com/shorts/'+id,
    'https://www.youtube.com/live/'+id,
    'https://www.youtube.com/embed/'+id
  ]) assert.equal(youtubeThumbnailUrl(url), 'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg')
})
test('untrusted hosts, ports and credentials never generate image requests', () => {
  for (const url of [
    'https://youtube.com.evil.invalid/watch?v=9Qi8gtKJS2c',
    'https://user@www.youtube.com/watch?v=9Qi8gtKJS2c',
    'https://youtu.be:444/9Qi8gtKJS2c',
    'http://youtu.be/9Qi8gtKJS2c', 'https://youtu.be/not-valid', 'https://www.youtube.com/channel/9Qi8gtKJS2c',
    'https://evil.invalid/watch?v=9Qi8gtKJS2c', 'javascript:alert(1)'
  ]) assert.equal(youtubeThumbnailUrl(url), null)
})
