// The few things the Worker does in Firestore, over its REST API.

const plain = (v) => {
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('integerValue' in v) return Number(v.integerValue);
  return v.stringValue ?? v.booleanValue ?? v.doubleValue ?? null;
};
const read = ({ name, fields = {}, updateTime }) => ({ name, updateTime, data: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, plain(v)])) });

/** Documents are { name, updateTime, data }, with times in ms. */
export function createStore({ project, fetch, token, base = 'https://firestore.googleapis.com/v1' }) {
  const root = `projects/${project}/databases/(default)/documents`;
  const ask = async (path, { method = 'GET', body } = {}) =>
    fetch(`${base}/${path}`, {
      method,
      headers: { authorization: `Bearer ${await token()}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const problem = async (what, response) => new Error(`could not ${what}: ${response.status} ${(await response.text()).slice(0, 300)}`);
  const safe = (path) => path.split('/').map(encodeURIComponent).join('/');
  /** One change to a document as it was read: the new time, or null when somebody changed or removed it in the meantime. */
  async function write(change, { updateTime }) {
    const response = await ask(`${root}:commit`, { method: 'POST', body: { writes: [{ ...change, currentDocument: { updateTime } }] } });
    if (response.ok) return (await response.json()).writeResults?.[0]?.updateTime || updateTime;
    const text = await response.text();
    if (/FAILED_PRECONDITION|NOT_FOUND|ABORTED/.test(text)) return null;
    throw new Error(`could not change a document: ${response.status} ${text.slice(0, 300)}`);
  }

  async function sorted(path, field, direction, limit) {
    const at = path.lastIndexOf('/');
    const parent = at < 0 ? root : `${root}/${safe(path.slice(0, at))}`;
    const response = await ask(`${parent}:runQuery`, {
      method: 'POST',
      body: { structuredQuery: { from: [{ collectionId: path.slice(at + 1) }], orderBy: [{ field: { fieldPath: field }, direction }], limit } },
    });
    if (!response.ok) throw await problem('read ' + path, response);
    return (await response.json()).filter((x) => x.document).map((x) => read(x.document));
  }

  return {
    oldest: (path, field, limit) => sorted(path, field, 'ASCENDING', limit),
    newest: (path, field, limit) => sorted(path, field, 'DESCENDING', limit),
    async get(path) {
      const response = await ask(`${root}/${safe(path)}`);
      if (response.status === 404) return null;
      if (!response.ok) throw await problem('read a document', response);
      return read(await response.json());
    },
    /** Marks a note as being sent. Null when it changed since it was read. */
    async claim(document, now) {
      const fields = { claimed: { timestampValue: new Date(now).toISOString() } };
      const updateTime = await write({ update: { name: document.name, fields }, updateMask: { fieldPaths: ['claimed'] } }, document);
      return updateTime && { ...document, updateTime };
    },
    /** Deletes a document, unless it changed since it was read. */
    remove: (document) => write({ delete: document.name }, document),
  };
}
