const ASN_API_URL = "https://asnumber.tuxli.ch/asnumber/asnum?ip=";
const FETCH_TIMEOUT_MS = 5000;

function showError(message) {
	const el = document.querySelector('#asns');
	el.textContent = message;
}

async function getAsnDetails(ipData) {
	const asn = {};
	for (const ip in ipData) {
		let json;
		try {
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
			const response = await fetch(ASN_API_URL + encodeURIComponent(ip), { signal: controller.signal });
			clearTimeout(timer);
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}`);
			}
			json = await response.json();
		} catch (error) {
			console.warn(`AS lookup failed for ${ip}: ${error}`);
			continue;
		}
		if (json.asn === undefined || json.asn === null) {
			console.warn(`AS lookup for ${ip} returned no asn`);
			continue;
		}
		if (!asn.hasOwnProperty(json.asn)) {
			asn[json.asn] = {
				"asn": json.asn,
				"prefixes": json.prefixes,
				"asname": json.asname,
				"asdesc": json.asdesc,
				"country": json.country,
				"rir": json.rir,
				"prefix": []
			};
		}
		if (json.prefix && !asn[json.asn].prefix.includes(json.prefix)) {
			asn[json.asn].prefix.push(json.prefix);
		}
	}
	return asn;
}

function renderAsnLinks(asn, bgpurl) {
	const container = document.querySelector('#asn');
	for (const key in asn) {
		const a = document.createElement('a');
		a.href = bgpurl + asn[key].asn;
		a.textContent = "AS" + asn[key].asn + ' ' + asn[key].asname;
		a.target = "_blank";

		const im = document.createElement('img');
		im.src = "icons/clipboard.png";
		im.alt = "Copy AS number";
		im.title = "Copy AS number";
		im.dataset.asn = asn[key].asn;
		im.className = "copy";
		im.addEventListener('click', copyToClipboard);

		const br = document.createElement('br');
		container.appendChild(im);
		container.appendChild(a);
		container.appendChild(br);
	}
}

function renderAsnDetails(asn) {
	const container = document.querySelector('#asns');
	for (const key in asn) {
		const entry = asn[key];
		const lines = [
			"AS: " + entry.asn,
			"Prefixes: " + entry.prefixes,
			"AS name: " + entry.asname,
			"AS desc: " + entry.asdesc,
			"Country: " + entry.country,
			"RIR: " + entry.rir
		];
		for (const prefix of entry.prefix) {
			lines.push("Prefix: " + prefix);
		}
		const div = document.createElement('div');
		div.textContent = lines.join("\n");
		div.style.whiteSpace = "pre-line";
		div.style.marginBottom = "10px";
		container.appendChild(div);
	}
}

function renderRequests(ipData) {
	const container = document.querySelector('#ips');
	for (const ip in ipData) {
		const div = document.createElement('div');
		div.textContent = ipData[ip].hostname + ' (' + ipData[ip].type.join(", ") + ') : ' + ip;
		container.appendChild(div);
	}
}

async function copyToClipboard(event) {
	const img = event.currentTarget;
	try {
		await navigator.clipboard.writeText(img.dataset.asn);
	} catch (error) {
		console.warn(`Clipboard copy failed: ${error}`);
		return;
	}
	img.style.border = "1px solid red";
	setTimeout(() => {
		img.style.border = 'none';
	}, 1000);
}

async function load() {
	const tabId = parseInt(window.location.hash.replace('#', ''), 10);
	if (Number.isNaN(tabId)) {
		showError("No tab id found in popup URL.");
		return;
	}

	const bgpurlResult = await browser.storage.sync.get("bgpurl");
	const bgpurl = bgpurlResult.bgpurl || "https://bgp.tools/as/";

	const ipData = chrome.runtime.getBackgroundPage().then(page => page.ipData[tabId]);
	const data = await ipData;
	if (!data || Object.keys(data).length === 0) {
		showError("No requests recorded for this tab yet. Reload the page and try again.");
		return;
	}

	const asn = await getAsnDetails(data);
	if (Object.keys(asn).length === 0) {
		showError("No AS number could be determined for the recorded IPs.");
	} else {
		renderAsnLinks(asn, bgpurl);
		renderAsnDetails(asn);
	}
	renderRequests(data);
}

window.addEventListener("load", load, false);
