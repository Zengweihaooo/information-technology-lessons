const table = Uint32Array.from({length: 256}, (_, value) => {
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return value;
});

function checksum(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function header(length, values) {
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  for (const [offset, size, value] of values) {
    if (size === 4) view.setUint32(offset, value, true);
    else view.setUint16(offset, value, true);
  }
  return bytes;
}

function makeZip(files) {
  const encoder = new TextEncoder();
  const body = [];
  const directory = [];
  const utf8 = 0x0800;
  const date = ((2026 - 1980) << 9) | (12 << 5) | 6;
  let offset = 0;
  let directorySize = 0;
  for (const {name, bytes} of files) {
    const path = encoder.encode(name);
    const length = bytes.byteLength;
    const crc = checksum(bytes);
    const entry = header(30, [
      [0,4,0x04034b50],[4,2,20],[6,2,utf8],[12,2,date],[14,4,crc],
      [18,4,length],[22,4,length],[26,2,path.length],
    ]);
    const index = header(46, [
      [0,4,0x02014b50],[4,2,20],[6,2,20],[8,2,utf8],[14,2,date],
      [16,4,crc],[20,4,length],[24,4,length],[28,2,path.length],[42,4,offset],
    ]);
    body.push(entry,path,bytes);
    directory.push(index,path);
    offset += entry.length + path.length + length;
    directorySize += index.length + path.length;
  }
  const end = header(22, [
    [0,4,0x06054b50],[8,2,files.length],[10,2,files.length],
    [12,4,directorySize],[16,4,offset],
  ]);
  return new Blob([...body,...directory,end], {type:'application/zip'});
}

if (typeof document !== 'undefined') {
  const button = document.querySelector('#ps4-download');
  const status = document.querySelector('#ps4-download-status');
  button?.addEventListener('click', async (event) => {
    event.preventDefault();
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled','true');
    try {
      status.textContent = '正在准备下载…';
      const response = await fetch('ps/lesson-4/教学包文件清单.json');
      if (!response.ok) throw new Error('manifest');
      const manifest = await response.json();
      const pieces = [];
      for (let index=0; index<manifest.length; index+=4) {
        const group = manifest.slice(index,index+4);
        const ready = await Promise.all(group.map(async ({name,url}) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(url);
          return {name,bytes:new Uint8Array(await res.arrayBuffer())};
        }));
        pieces.push(...ready);
        status.textContent = `已准备 ${pieces.length} / ${manifest.length} 个文件`;
      }
      const url = URL.createObjectURL(makeZip(pieces));
      const download = document.createElement('a');
      download.href = url;
      download.download = '第4课_套索工具_教学包.zip';
      download.click();
      setTimeout(() => URL.revokeObjectURL(url),60000);
      status.textContent = '已开始下载 ZIP';
    } catch {
      status.textContent = '打包下载失败。可以用下方链接逐个下载文件。';
    } finally {
      button.removeAttribute('aria-disabled');
    }
  });
}
