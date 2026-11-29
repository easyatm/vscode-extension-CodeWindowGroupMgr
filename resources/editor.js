const api = acquireVsCodeApi();
document.querySelector('footer').addEventListener('click', event => {
  const action = event.target.closest('button')?.dataset.action;
  if (action) api.postMessage({ action, name: document.querySelector('#name')?.value, selected: [...document.querySelectorAll('input:checked')].map(input => input.value) });
});
function refreshPresence() {
  if (!document.hidden) api.postMessage({action:'presence'});
}
window.addEventListener('message', event => {
  if (event.data?.type !== 'presence') { document.querySelector('#status').textContent = event.data; return; }
  const active = new Set(event.data.uris);
  for (const row of document.querySelectorAll('.row[data-uri]')) {
    const online = active.has(row.dataset.uri);
    row.classList.toggle('online', online);
    row.classList.toggle('offline', !online);
    row.querySelector('.status b').textContent = online ? '在线' : '离线';
  }
});
document.addEventListener('visibilitychange', refreshPresence);
setInterval(refreshPresence, 2000);
refreshPresence();