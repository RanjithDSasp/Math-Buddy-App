async function postAPI(route, payload) {
  const response = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    const detail = data.detail;
    throw new Error(typeof detail === 'string'
      ? detail : 'Check your inputs. HTTP ' + response.status);
  }
  return data;
}
