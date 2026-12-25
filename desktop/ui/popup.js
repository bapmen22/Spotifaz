const d = JSON.parse(decodeURIComponent(location.hash.slice(1))); w.textContent = 'Сейчас играет · ' + d.app; t.textContent = d.title; a.textContent = d.artist; t.title = d.title;
