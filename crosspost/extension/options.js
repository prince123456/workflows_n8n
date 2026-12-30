const m = document.getElementById('m'), go = document.getElementById('go')
go.onclick = async () => { go.disabled = true; m.textContent = 'Finish signing in in the new window.'; const r = await chrome.runtime.sendMessage({ type: 'signin' }); m.textContent = r?.ok ? 'Connected. Open any YouTube video.' : 'You weren’t signed in. Try again.'; go.disabled = false }
