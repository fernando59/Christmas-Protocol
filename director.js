// Director del juego. Este módulo se ejecuta únicamente en el servidor.
const ROOM_IDS = Object.freeze(['recepcion', 'archivo', 'tesoreria', 'deposito', 'pasillo']);
const EVENTS = Object.freeze(['start', 'seen', 'lost', 'proof', 'win']);

function normalizeDirectorInput(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Entrada inválida');
  if (!EVENTS.includes(raw.event)) throw new TypeError('Evento inválido');
  if (!Number.isInteger(raw.proofs) || raw.proofs < 0 || raw.proofs > 3) throw new TypeError('Pruebas inválidas');
  if (!Number.isFinite(raw.seconds) || raw.seconds < 0) throw new TypeError('Tiempo inválido');
  const lastSeenRoom = raw.lastSeenRoom ?? null;
  if (lastSeenRoom !== null && !ROOM_IDS.includes(lastSeenRoom)) throw new TypeError('Sala inválida');
  const counts = raw.observedCounts ?? {};
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) throw new TypeError('Historial inválido');
  const observedCounts = Object.fromEntries(ROOM_IDS.map(room => [room, 0]));
  for (const [room, count] of Object.entries(counts)) {
    if (!ROOM_IDS.includes(room) || !Number.isInteger(count) || count < 0) throw new TypeError('Contador inválido');
    observedCounts[room] = Math.min(count, 99);
  }
  return { event: raw.event, proofs: raw.proofs, seconds: Math.floor(raw.seconds), lastSeenRoom, observedCounts };
}

function observedRooms(input) {
  return ROOM_IDS.filter(room => input.observedCounts[room] > 0 || room === input.lastSeenRoom);
}

function localDecision(input) {
  const known = observedRooms(input);
  const preferred = [...known].sort((a, b) =>
    input.observedCounts[b] - input.observedCounts[a] ||
    Number(b === input.lastSeenRoom) - Number(a === input.lastSeenRoom)
  )[0];
  if (input.event === 'win') {
    return { source: 'local', action: 'patrol', room: 'pasillo', dialogue: '¡Los regalos vuelven al barrio!' };
  }
  if ((input.event === 'lost' || input.event === 'seen') && preferred) {
    return { source: 'local', action: 'search_room', room: preferred, dialogue: '¡Voy a revisar por aquí, pues!' };
  }
  return {
    source: 'local', action: 'patrol', room: 'pasillo',
    dialogue: input.event === 'proof' ? '¡Esos papeles tienen que estar por aquí!' : '¡Qué silencio en esta alcaldía!'
  };
}

const schema = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['search_room', 'patrol'] },
    room: { type: 'string', enum: ROOM_IDS },
    dialogue: { type: 'string' }
  },
  required: ['action', 'room', 'dialogue'],
  additionalProperties: false
};

function validDecision(result, input) {
  return result && ['search_room', 'patrol'].includes(result.action) &&
    ROOM_IDS.includes(result.room) && typeof result.dialogue === 'string' &&
    result.dialogue.trim().length > 0 &&
    (result.action !== 'search_room' || observedRooms(input).includes(result.room));
}

async function getDirectorDecision(raw, options = {}) {
  const input = normalizeDirectorInput(raw);
  const fallback = localDecision(input);
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey) return fallback;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  try {
    const response = await fetchImpl('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
      body: JSON.stringify({
        model: options.model || process.env.OPENAI_MODEL || 'gpt-6-luna',
        instructions: 'Eres el director de un juego ficticio de terror navideño en Santa Cruz, Bolivia. ' +
          'Decide search_room solo para una sala observada (contador positivo o lastSeenRoom); ' +
          'en otro caso elige patrol. Considera los hábitos observados. ' +
          'Escribe una frase breve de villano ficticio en español, de máximo 100 caracteres. ' +
          'Si event es win, usa patrol y escribe un titular ficticio de victoria. No nombres personas reales.',
        input: JSON.stringify(input),
        text: { format: { type: 'json_schema', name: 'terror_director', strict: true, schema } }
      })
    });
    if (!response.ok) return fallback;
    const body = await response.json();
    if (body.status && body.status !== 'completed') return fallback;
    const text = body.output?.flatMap(item => item.content || []).find(item => item.type === 'output_text')?.text;
    const result = JSON.parse(text);
    if (!validDecision(result, input)) return fallback;
    return { source: 'openai', action: result.action, room: result.room, dialogue: result.dialogue.trim().slice(0, 120) };
  } catch {
    return fallback;
  }
}

module.exports = { ROOM_IDS, normalizeDirectorInput, localDecision, getDirectorDecision };
