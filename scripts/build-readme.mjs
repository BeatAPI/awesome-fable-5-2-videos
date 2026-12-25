import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const checkOnly = process.argv.includes('--check');

const UTM = 'utm_source=github&utm_medium=referral&utm_campaign=awesome-fable-5-2-videos';
const GALLERY_EN = `https://beatapi.io/fable-5-2-videos?${UTM}`;
const GALLERY_ZH = `https://beatapi.io/zh/fable-5-2-videos?${UTM}`;
const API_EN = `https://beatapi.io/claude-fable-5-2-api?${UTM}`;
const API_ZH = `https://beatapi.io/zh/claude-fable-5-2-api?${UTM}`;
const PRICING_EN = `https://beatapi.io/pricing?${UTM}`;
const PRICING_ZH = `https://beatapi.io/zh/pricing?${UTM}`;
const DOCS_URL = 'https://beatapi.io/docs/quick-guide';

const CATEGORY_ORDER = [
  { id: 'Explainers', zh: '原理讲解' },
  { id: 'Workflow demonstrations', zh: '工作流演示' },
  { id: 'Launch films', zh: '产品宣传片' },
  { id: 'Interactive demos', zh: '交互演示' },
  { id: 'Music videos', zh: '音乐视频' },
  { id: 'Video editing', zh: '视频剪辑' },
  { id: 'Animation', zh: '动画短片' },
  { id: '3D films', zh: '3D 场景' },
  { id: 'Game demos', zh: '游戏演示' },
  { id: 'Motion graphics', zh: '动态图形' },
];

const guardB64 = [
  'Y2l2aXRhaQ==', 'cmVkZGl0LmNvbQ==', 'ZmFsLmFp', 'b3BlbnJvdXRlcg==',
  'cmVwbGljYXRl', 'a2llLmFp', 'd2F2ZXNwZWVk', 'YWltbGFwaQ==',
  'cGlhcGk=', 'bXVhcGk=', 'eW91bWluZA==', 'cHJvbXB0YmFzZQ==',
  'ZnJlZWJlYXRmaXQ=', 'ZXZhbGNhc2Vz',
];
const guardTerms = guardB64.map((s) => Buffer.from(s, 'base64').toString('ascii'));

function assertClean(text, label) {
  const low = text.toLowerCase();
  for (const term of guardTerms) {
    assert.ok(!low.includes(term), `${label}: disallowed reference detected`);
  }
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function categoryZh(enName) {
  return CATEGORY_ORDER.find((c) => c.id === enName)?.zh ?? enName;
}

function slugAnchor(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const videos = JSON.parse(readFileSync(join(ROOT, 'data/videos.json'), 'utf8'));
assert.ok(Array.isArray(videos) && videos.length > 0, 'data/videos.json must be a non-empty array');

const ids = new Set();
for (const item of videos) {
  assertClean(JSON.stringify(item), item.id ?? 'video');
  assert.ok(item.id && !ids.has(item.id), `duplicate or empty id: ${item.id}`);
  ids.add(item.id);
  assert.match(item.sourceUrl, /^https:\/\/x\.com\/[A-Za-z0-9_]+\/status\/\d+$/, `${item.id}: expected verified X source URL`);
  assert.ok(Array.isArray(item.media) && item.media[0]?.url && item.media[0]?.poster, `${item.id}: missing media url/poster`);
  const casePath = join(ROOT, 'cases', `${item.id}.md`);
  assert.ok(existsSync(casePath), `${item.id}: missing cases/${item.id}.md`);
  assertClean(readFileSync(casePath, 'utf8'), `cases/${item.id}.md`);
}

// Ensure no orphan case markdown files exist under cases/
const expectedCaseFiles = new Set(['README.md', ...videos.map((v) => `${v.id}.md`)]);
for (const file of readdirSync(join(ROOT, 'cases'))) {
  if (file.endsWith('.md')) {
    assert.ok(expectedCaseFiles.has(file), `Orphan case file found: cases/${file}`);
  }
}

function renderCard(item, locale) {
  const isZh = locale === 'zh';
  const title = isZh ? (item.titleZh || item.title) : item.title;
  const media = item.media[0];
  const detailHref = `./cases/${item.id}.md`;
  const author = item.author.replace(/^@/, '');
  const playLabel = isZh ? '播放视频' : 'Play Video';
  const detailLabel = isZh ? '详情' : 'Details';
  const webLabel = isZh ? '网页画廊' : 'Web Gallery';
  const galleryUrl = isZh ? GALLERY_ZH : GALLERY_EN;
  const catLabel = isZh ? categoryZh(item.category) : item.category;

  return [
    '    <td width="33%" valign="top">',
    `      <a href="${detailHref}"><img src="${media.poster}" alt="${escapeHtml(title)}" width="100%" /></a><br />`,
    `      <b><a href="${detailHref}">${escapeHtml(title)}</a></b><br />`,
    `      <a href="${item.sourceUrl}">@${escapeHtml(author)}</a> · <a href="${media.url}">${playLabel}</a> · <a href="${detailHref}">${detailLabel}</a><br />`,
    `      <sub>${escapeHtml(catLabel)} · <a href="${galleryUrl}">${webLabel}</a></sub>`,
    '    </td>',
  ].join('\n');
}

function renderGrid(items, locale) {
  const lines = ['<table>'];
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    lines.push('  <tr>');
    for (const item of chunk) {
      lines.push(renderCard(item, locale));
    }
    for (let pad = chunk.length; pad < 3; pad += 1) {
      lines.push('    <td width="33%" valign="top"></td>');
    }
    lines.push('  </tr>');
  }
  lines.push('</table>');
  return lines.join('\n');
}

function renderReadme(locale) {
  const isZh = locale === 'zh';
  const count = videos.length;
  const galleryUrl = isZh ? GALLERY_ZH : GALLERY_EN;
  const apiUrl = isZh ? API_ZH : API_EN;
  const pricingUrl = isZh ? PRICING_ZH : PRICING_EN;
  const heroAlt = isZh ? 'Fable 5.2 视频画廊 — BeatAPI' : 'Fable 5.2 Video Gallery by BeatAPI';

  const catCounts = CATEGORY_ORDER
    .map((c) => ({ ...c, items: videos.filter((v) => v.category === c.id) }))
    .filter((c) => c.items.length > 0);

  const catLinks = catCounts
    .map((c) => `[${isZh ? c.zh : c.id} (${c.items.length})](./cases/README.md#${slugAnchor(c.id)})`)
    .join(' · ');

  if (isZh) {
    return [
      '<p align="center">',
      `  <a href="${galleryUrl}">`,
      `    <img src="./assets/readme-hero.png" alt="${heroAlt}" width="100%" />`,
      '  </a>',
      '</p>',
      '',
      '# Awesome Fable 5.2 Videos',
      '',
      `由 [BeatAPI](${galleryUrl}) 整理的 **${count} 个 Fable 5.2 真实 X 创作者视频、动画与交互作品**。`,
      '',
      `**[网页视频画廊](${galleryUrl})** · **[Claude Fable 5.2 API](${apiUrl})** · **[价格方案](${pricingUrl})** · **[API 文档](${DOCS_URL})** · **[English](./README.md)** · **[按用途浏览](./cases/README.md)**`,
      '',
      `**分类导航：** ${catLinks}`,
      '',
      `## 全部 ${count} 个视频案例`,
      '',
      renderGrid(videos, 'zh'),
      '',
      '[按用途浏览全部案例](./cases/README.md) · [收录说明与数据](./data/videos.json) · [贡献案例](./CONTRIBUTING.md)',
      '',
      '## 许可',
      '',
      'BeatAPI 原创文档采用 [MIT](./LICENSE) 许可。视频、音乐和第三方素材的权利归原作者所有，不适用本仓库的 MIT 许可。',
      '',
      '封面为示意设计，不作为模型生成案例。',
      '',
      '## 更多案例库',
      '',
      '- [Fable 5.2](https://beatapi.io/zh/fable-5-2-videos) · [GitHub](https://github.com/BeatAPI/awesome-fable-5-2-videos)',
      '- [Seedream 5.5](https://beatapi.io/zh/seedream-5-5-prompts) · [GitHub](https://github.com/BeatAPI/awesome-seedream-5-5-prompts)',
      '- [GPT Image 2.6](https://beatapi.io/zh/gpt-image-2-6-prompts) · [GitHub](https://github.com/BeatAPI/awesome-gpt-image-2-6-prompts)',
      '- [MiniMax H3 Image](https://beatapi.io/zh/minimax-h3-image-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-image-prompts)',
      '- [MiniMax H3 Video](https://beatapi.io/zh/minimax-h3-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-prompts)',
      '',
      '[BeatAPI 首页](https://beatapi.io/zh)',
      '',
    ].join('\n');
  }

  return [
    '<p align="center">',
    `  <a href="${galleryUrl}">`,
    `    <img src="./assets/readme-hero.png" alt="${heroAlt}" width="100%" />`,
    '  </a>',
    '</p>',
    '',
    '# Awesome Fable 5.2 Videos',
    '',
    `**${count} verified X-sourced Fable 5.2 videos, animations, and interactive demos**, curated by [BeatAPI](${galleryUrl}).`,
    '',
    `**[Web Video Gallery](${galleryUrl})** · **[Claude Fable 5.2 API](${apiUrl})** · **[Pricing](${pricingUrl})** · **[API Docs](${DOCS_URL})** · **[中文](./README.zh-CN.md)** · **[By Use Case](./cases/README.md)**`,
    '',
    `**Categories:** ${catLinks}`,
    '',
    `## All ${count} Video Cases`,
    '',
    renderGrid(videos, 'en'),
    '',
    '[Browse by use case](./cases/README.md) · [Source notes and data](./data/videos.json) · [Contribute](./CONTRIBUTING.md)',
    '',
    '## License',
    '',
    'BeatAPI-authored documentation and index structure: [MIT](./LICENSE). Third-party videos, music, prompts and assets retain their own rights; they are not covered by this license. Videos are hosted as WebM copies; creator links open the original posts.',
    '',
    'Cover artwork is illustrative and is not presented as a model-generated case.',
    '',
    '## More galleries',
    '',
    '- [Fable 5.2](https://beatapi.io/fable-5-2-videos) · [GitHub](https://github.com/BeatAPI/awesome-fable-5-2-videos)',
    '- [Seedream 5.5](https://beatapi.io/seedream-5-5-prompts) · [GitHub](https://github.com/BeatAPI/awesome-seedream-5-5-prompts)',
    '- [GPT Image 2.6](https://beatapi.io/gpt-image-2-6-prompts) · [GitHub](https://github.com/BeatAPI/awesome-gpt-image-2-6-prompts)',
    '- [MiniMax H3 Image](https://beatapi.io/minimax-h3-image-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-image-prompts)',
    '- [MiniMax H3 Video](https://beatapi.io/minimax-h3-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-prompts)',
    '',
    '[BeatAPI home](https://beatapi.io)',
    '',
  ].join('\n');
}

function renderCasesIndex() {
  const lines = [
    '# Fable 5.2 videos by use case',
    '',
    `[All ${videos.length} videos](../README.md) · [Web Video Gallery](${GALLERY_EN}) · [Claude Fable 5.2 API](${API_EN}) · [Pricing](${PRICING_EN})`,
    '',
  ];
  for (const cat of CATEGORY_ORDER) {
    const items = videos.filter((v) => v.category === cat.id);
    if (items.length === 0) continue;
    lines.push(`## ${cat.id}`, '');
    for (const item of items) {
      const author = item.author.replace(/^@/, '');
      lines.push(`- [${item.title}](${item.id}.md) · [@${author}](${item.sourceUrl})`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

const targets = [
  ['README.md', renderReadme('en')],
  ['README.zh-CN.md', renderReadme('zh')],
  ['cases/README.md', renderCasesIndex()],
];

let differs = false;
for (const [rel, expected] of targets) {
  assertClean(expected, rel);
  const full = join(ROOT, rel);
  const current = existsSync(full) ? readFileSync(full, 'utf8') : null;
  if (current !== expected) {
    differs = true;
    if (!checkOnly) {
      writeFileSync(full, expected);
    }
  }
}

if (checkOnly && differs) {
  throw new Error('Generated files are out of date; run node scripts/build-readme.mjs');
}

console.log(JSON.stringify({ videos: videos.length, check: 'passed', mode: checkOnly ? 'check' : 'build' }));
