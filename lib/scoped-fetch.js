// Limits every database request to one owner and never follows redirects.
export const scopedFetch = (userId) => (input, init = {}) => {
  const url = new URL(input);
  const method = init.method || 'GET';
  let { body } = init;
  const own = (row) => ({ ...row, user_id: userId });
  if (url.pathname.includes('/rpc/')) body = JSON.stringify({ ...JSON.parse(body), owner: userId });
  else {
    if (method !== 'POST') url.searchParams.append('user_id', `eq.${userId}`);
    if (body) { const data = JSON.parse(body); body = JSON.stringify(Array.isArray(data) ? data.map(own) : own(data)); }
    const columns = url.searchParams.get('columns');
    if (columns) url.searchParams.set('columns', `${columns},"user_id"`);
  }
  return fetch(url, { ...init, body, redirect: 'manual' });
};
