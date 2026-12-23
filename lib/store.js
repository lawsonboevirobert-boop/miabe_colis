// Stockage des données du site.
// - En production (Render) : MongoDB Atlas via MONGODB_URI, pour que les modifications
//   faites dans le dashboard ne soient pas perdues au redémarrage du serveur.
// - En local : un simple fichier JSON (data/site-data.json).
const fs = require('fs/promises');
const path = require('path');
const DEFAULT = require('../data/default-data.json');

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'site-data.json');

let collection = null;
let cache = null;
let queue = Promise.resolve();

function withDefaults(data) {
  return { ...structuredClone(DEFAULT), ...data };
}

async function init() {
  if (process.env.MONGODB_URI) {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
    collection = client.db(process.env.MONGODB_DB || 'miabe_colis').collection('site');
    const doc = await collection.findOne({ _id: 'main' });
    if (doc) {
      const { _id, ...rest } = doc;
      cache = withDefaults(rest);
    } else {
      cache = structuredClone(DEFAULT);
      await persist(cache);
    }
    console.log('[store] MongoDB connecté');
    return;
  }

  if (process.env.NODE_ENV === 'production') {
    console.warn('[store] ATTENTION : MONGODB_URI absent. Les modifications du dashboard seront perdues à chaque redémarrage.');
  }
  try {
    cache = withDefaults(JSON.parse(await fs.readFile(DATA_FILE, 'utf8')));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    cache = structuredClone(DEFAULT);
    await persist(cache);
  }
  console.log('[store] Fichier local :', DATA_FILE);
}

async function persist(data) {
  if (collection) {
    await collection.replaceOne({ _id: 'main' }, { _id: 'main', ...data }, { upsert: true });
    return;
  }
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, DATA_FILE);
}

function get() {
  return cache;
}

// Applique une modification et l'enregistre. Les écritures passent une par une.
function update(mutator) {
  const run = queue.then(async () => {
    const draft = structuredClone(cache);
    const result = await mutator(draft);
    await persist(draft);
    cache = draft;
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

module.exports = { init, get, update };
