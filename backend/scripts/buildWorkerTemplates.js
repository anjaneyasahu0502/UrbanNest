const fs = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');

const viewsPath = path.join(__dirname, '..', 'views');
const outputPath = path.join(__dirname, '..', 'worker-templates.generated.cjs');
const keywords = new Set((
    'await break case catch class const continue debugger default delete do else export extends finally for function ' +
    'if import in instanceof let new return super switch this throw try typeof var void while with yield null true false'
).split(' '));
const globals = new Set((
    'Array BigInt Boolean Date Error EvalError Float32Array Float64Array Infinity Intl JSON Map Math NaN Number ' +
    'Object Promise Proxy RangeError ReferenceError Reflect RegExp Set String Symbol SyntaxError TypeError ' +
    'Uint8Array Uint16Array Uint32Array URIError WeakMap WeakSet decodeURI decodeURIComponent encodeURI ' +
    'encodeURIComponent escape eval globalThis isFinite isNaN parseFloat parseInt process undefined unescape'
).split(' '));
const templateDeclarations = new Set(['heroListing', '_success', '_error', 'user']);

function findTemplates(directory, relativeDirectory = '') {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const relativePath = path.posix.join(relativeDirectory, entry.name);
        const absolutePath = path.join(directory, entry.name);
        if (entry.isDirectory()) return findTemplates(absolutePath, relativePath);
        return entry.isFile() && entry.name.endsWith('.ejs')
            ? [{ relativePath, absolutePath }]
            : [];
    });
}

const templates = findTemplates(viewsPath).map(({ relativePath, absolutePath }) => {
    const source = fs.readFileSync(absolutePath, 'utf8');
    const template = new ejs.Template(source, {
        compileDebug: false,
        filename: absolutePath,
        _with: false,
    });
    template.generateSource();
    const locals = new Set();
    for (const [, , tag] of source.matchAll(/<%([=-]?)([\s\S]*?)%>/g)) {
        for (const [, name] of tag.matchAll(/\b([A-Za-z_$][\w$]*)\b/g)) {
            if (!keywords.has(name) && !globals.has(name) && !templateDeclarations.has(name)) {
                locals.add(name);
            }
        }
    }
    const localBindings = [...locals]
        .map((name) => `        var ${name} = locals.${name};`)
        .join('\n');
    return `    ${JSON.stringify(relativePath)}: function(locals, escapeFn, include, rethrow) {
        var __output = "";
        function __append(value) { if (value !== undefined && value !== null) __output += value; }
${localBindings}
${template.source.split('\n').map((line) => `            ${line}`).join('\n')}
        return __output;
    }`;
});

const output = `function escapeXML(value) {
    const rules = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&#34;', "'": '&#39;' };
    return String(value == null ? '' : value).replace(/[&<>'"]/g, (character) => rules[character]);
}

module.exports = {
    escapeXML,
${templates.join(',\n')}
};
`;

fs.writeFileSync(outputPath, output);
