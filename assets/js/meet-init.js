// Jitsi Meet External API initialization for dedicated meeting page.
// Reads JWT from URL parameter (?token=XXX) and initializes the meeting.
(() => {
  const container = document.querySelector('#jaas-container');
  const loading = document.querySelector('#meet-loading');
  if (!container) return;

  const domainEl = document.querySelector('meta[name="jaas-domain"]');
  const appIdEl = document.querySelector('meta[name="jaas-appid"]');
  const roomEl = document.querySelector('meta[name="jaas-room"]');

  const domain = domainEl?.getAttribute("content") || "";
  const appId = appIdEl?.getAttribute("content") || "";
  const room = roomEl?.getAttribute("content") || "mymeeting";
  const roomName = `${appId}/${room}`;

  const params = new URLSearchParams(location.search);
  const token = params.get('token') || '';

  if (token) {
    try { history.replaceState(null, '', location.pathname); } catch {}
  }

  if (!token) {
    container.innerHTML = '<p class="text-muted">No host token provided. Open the room from your <a href="/instructor/dashboard/">host dashboard</a>.</p>';
    if (loading) loading.style.display = 'none';
    return;
  }

  try {
    const api = new JitsiMeetExternalAPI(domain, {
      roomName: roomName,
      parentNode: container,
      width: '100%',
      height: '100%',
      jwt: token,
    });

    api.on('videoConferenceJoined', () => {
      if (loading) loading.style.display = 'none';
    });

    api.on('readyToClose', () => {
      if (loading) loading.style.display = 'none';
    });
  } catch (err) {
    console.error('Jitsi Meet External API failed:', err);
    container.innerHTML = '<p class="error">Could not connect to the meeting. Please try again.</p>';
    if (loading) loading.style.display = 'none';
  }
})();
