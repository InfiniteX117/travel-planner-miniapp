const { parseItinerary, parseDraft } = require('./lib/core/parser');
const { materializeTrip } = require('./lib/core/model');
const { sanitizeAiDraft, requestStructuredDraft } = require('./ai');

function fail(code, error) {
  return { ok: false, code, error };
}

async function handle(event, options) {
  const input = event || {};
  const opts = options || {};
  const text = typeof input.text === 'string' ? input.text : '';
  let local;
  try {
    // parseItinerary 会完整校验长度、天数和可勾选活动，也作为 AI 不可用时的保底结果。
    local = parseItinerary(text, { now: opts.now || Date.now(), idFactory: opts.idFactory, engine: 'local' });
  } catch (error) {
    return fail(error.code || 'PARSE_FAILED', error.message || '文字规划解析失败');
  }
  if (!input.preferAI) {
    return { ok: true, trip: local, engine: 'local', fallbackReason: '' };
  }
  if (!opts.requestStructuredDraft && !process.env.DEEPSEEK_API_KEY) {
    return { ok: true, trip: local, engine: 'local', fallbackReason: '云端未配置 DEEPSEEK_API_KEY，已使用本地规则识别。' };
  }
  try {
    const fallbackDraft = parseDraft(text);
    const request = opts.requestStructuredDraft || requestStructuredDraft;
    const rawDraft = await request(text, opts);
    const safeDraft = sanitizeAiDraft(rawDraft, fallbackDraft);
    const trip = materializeTrip(safeDraft, {
      sourceText: text.replace(/\r\n?/g, '\n').trim(),
      engine: 'online',
      now: opts.now || Date.now(),
      idFactory: opts.idFactory,
      warnings: safeDraft.warnings
    });
    return { ok: true, trip, engine: 'online', fallbackReason: '' };
  } catch (error) {
    return {
      ok: true,
      trip: local,
      engine: 'local',
      fallbackReason: 'AI 整理暂不可用，已使用本地规则识别，请核对时段。'
    };
  }
}

exports.main = async (event) => handle(event);
exports.handle = handle;

