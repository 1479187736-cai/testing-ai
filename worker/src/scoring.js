import quiz from './quiz.json';

export const QUESTIONS = quiz.questions;
export const QUIZ_VERSION = quiz.version;

const PERSONAS = ['J', 'M', 'G', 'F'];
const BURNOUTS = ['T', 'P', 'C', 'O'];
const BANDS = [19, 39, 59, 79, 100];

function validate() {
  if (!Array.isArray(QUESTIONS) || QUESTIONS.length !== 16) {
    throw new Error('quiz.json: expected 16 questions');
  }
  const groups = [
    { key: 'persona', types: PERSONAS },
    { key: 'burnout', types: BURNOUTS },
  ];
  for (const group of groups) {
    const qs = QUESTIONS.filter((q) => q.group === group.key);
    if (qs.length !== 8) throw new Error(`quiz.json: ${group.key} needs 8 questions`);
    for (const type of group.types) {
      const picks = [];
      for (const q of qs) {
        const opts = q.options.filter((o) => o.type === type);
        if (opts.length !== 1) throw new Error(`${q.id}: type ${type} must appear once`);
        picks.push(opts[0].intensity);
      }
      const zeros = picks.filter((v) => v === 0).length;
      const ones = picks.filter((v) => v === 1).length;
      const twos = picks.filter((v) => v === 2).length;
      if (zeros !== 2 || ones !== 4 || twos !== 2) {
        throw new Error(`${type}: expected 2x0, 4x1, 2x2, got ${zeros}/${ones}/${twos}`);
      }
    }
  }
  for (const q of QUESTIONS) {
    if (!q.options || q.options.length !== 4) throw new Error(`${q.id}: needs 4 options`);
  }
}
validate();

function pickOne(scores, order, answers, group, questions) {
  const max = Math.max(...order.map((t) => scores[t]));
  let tied = order.filter((t) => scores[t] === max);
  if (tied.length === 1) return tied[0];

  const twos = {};
  const last = {};
  tied.forEach((t) => { twos[t] = 0; last[t] = -1; });

  answers.forEach((optIdx, i) => {
    const q = questions[i];
    if (q.group !== group) return;
    const o = q.options[optIdx];
    if (twos[o.type] == null) return;
    if (o.intensity === 2) twos[o.type] += 1;
    last[o.type] = i;
  });

  tied.sort((a, b) =>
    twos[b] - twos[a] ||
    last[b] - last[a] ||
    order.indexOf(a) - order.indexOf(b)
  );
  return tied[0];
}

function hash4(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return String(Math.abs(h) % 10000).padStart(4, '0');
}

export function computeResult(answers, sourceQuiz = quiz) {
  const questions = sourceQuiz.questions;
  if (!Array.isArray(answers) || answers.length !== 16) {
    const err = new Error('answers must have 16 items');
    err.code = 'invalid_answers';
    throw err;
  }
  for (const a of answers) {
    if (!Number.isInteger(a) || a < 0 || a > 3) {
      const err = new Error('each answer must be 0-3');
      err.code = 'invalid_answers';
      throw err;
    }
  }

  const pScores = { J: 0, M: 0, G: 0, F: 0 };
  const bScores = { T: 0, P: 0, C: 0, O: 0 };
  let eRaw = 0;
  let dRaw = 0;

  questions.forEach((q, i) => {
    const o = q.options[answers[i]];
    if (q.group === 'persona') { pScores[o.type] += 1; eRaw += o.intensity; }
    else { bScores[o.type] += 1; dRaw += o.intensity; }
  });

  const E = Math.round((eRaw / 16) * 100);
  const D = Math.round((dRaw / 16) * 100);
  const G = Math.abs(E - D);
  const persona = pickOne(pScores, PERSONAS, answers, 'persona', questions);
  const burnout = pickOne(bScores, BURNOUTS, answers, 'burnout', questions);
  const direction = E - D >= 20 ? 'external' : D - E >= 20 ? 'private' : 'balanced';
  const bandIndex = BANDS.findIndex((max) => G <= max);
  const serial = hash4(answers.join('') + persona + burnout + E + '-' + D);

  return {
    persona,
    burnout,
    E,
    D,
    G,
    direction,
    bandIndex,
    serial,
    answers: answers.slice(),
    version: sourceQuiz.version,
    personaScores: pScores,
    burnoutScores: bScores,
    personaCandidates: PERSONAS.filter((t) => pScores[t] === Math.max(...Object.values(pScores))),
    burnoutCandidates: BURNOUTS.filter((t) => bScores[t] === Math.max(...Object.values(bScores))),
    createdAt: Date.now(),
  };
}
