/**
 * TEST-ONLY in-memory replacement for a Mongoose Model. Implements only
 * the subset of the API our services actually call:
 *   Model.create, Model.findOne, Model.findById, Model.updateOne,
 *   Model.updateMany, doc.save(), doc.toJSON()/JSON serialization.
 * Supports basic equality filters, $gt (used for expiresAt checks) and
 * .select('+field') / .sort() as no-ops (single-record collections in
 * these tests don't need real sorting/projection semantics beyond
 * "most recent first", which we implement directly).
 */
let idCounter = 1;

function matches(doc, query) {
  return Object.entries(query).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && '$gt' in cond) {
      return doc[key] && doc[key].getTime() > cond.$gt.getTime();
    }
    return String(doc[key]) === String(cond);
  });
}

function makeDoc(store, defaults, data) {
  const doc = { _id: `id_${idCounter++}`, createdAt: new Date(), updatedAt: new Date(), ...defaults, ...data };
  doc.save = async function save() {
    doc.updatedAt = new Date();
    const idx = store.findIndex((d) => d._id === doc._id);
    if (idx >= 0) store[idx] = doc;
    return doc;
  };
  doc.toJSON = function toJSON() {
    const { save, toJSON: _t, passwordHash, otpHash, tokenHash, verifiedTokenHash, ...rest } = doc;
    return rest;
  };
  return doc;
}

function createFakeModel(defaults = {}) {
  const store = [];

  function findOneChain(query) {
    let results = store.filter((d) => matches(d, query));
    return {
      sort(sortSpec) {
        const [field, dir] = Object.entries(sortSpec)[0];
        results = results.slice().sort((a, b) => {
          const av = a[field] instanceof Date ? a[field].getTime() : a[field];
          const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
          return dir === -1 ? bv - av : av - bv;
        });
        return this;
      },
      select() {
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve(results[0] || null).then(resolve, reject);
      },
    };
  }

  return {
    async create(data) {
      const doc = makeDoc(store, defaults, data);
      store.push(doc);
      return doc;
    },
    findOne(query) {
      return findOneChain(query);
    },
    async findById(id) {
      return store.find((d) => d._id === id) || null;
    },
    async updateOne(query, update) {
      const doc = store.find((d) => matches(d, query));
      if (doc && update.$set) Object.assign(doc, update.$set);
      return { acknowledged: true };
    },
    async updateMany(query, update) {
      const docs = store.filter((d) => matches(d, query));
      docs.forEach((d) => update.$set && Object.assign(d, update.$set));
      return { acknowledged: true, modifiedCount: docs.length };
    },
    __store: store,
  };
}

module.exports = { createFakeModel };
