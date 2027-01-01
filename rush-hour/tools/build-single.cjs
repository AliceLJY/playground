// 打成一个能直接点开的单文件：node tools/build-single.cjs [输出路径]
const fs = require('node:fs'), path = require('node:path'), D = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(D, 'index.html'), 'utf8').replace(/<script src="(src\/[\w.]+)"><\/script>/g, (_, f) => '<script>\n' + fs.readFileSync(path.join(D, f), 'utf8').replace(/<\/script/g, '<\\/script') + '</script>');
const out = process.argv[2] || path.join(D, 'rush-hour-single.html'); fs.writeFileSync(out, html); console.log(out, (html.length / 1024).toFixed(0) + ' KB');
