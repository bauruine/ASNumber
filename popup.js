const ASN_API_URL = "https://asnumber.tuxli.ch/asnumber/asnum?ip=";
const FETCH_TIMEOUT_MS = 5000;

function showMessage(container, message) {
	const el = document.createElement('div');
	el.className = "message";
	el.textContent = message;
	container.appendChild(el);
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
				"prefix": [],
				"ips": []
			};
		}
		if (json.prefix && !asn[json.asn].prefix.includes(json.prefix)) {
			asn[json.asn].prefix.push(json.prefix);
		}
		asn[json.asn].ips.push({ ip: ip, ...ipData[ip] });
	}
	return asn;
}

function makeCopyButton(asnNumber) {
	const im = document.createElement('img');
	im.src = "icons/clipboard.png";
	im.alt = "Copy AS number";
	im.title = "Copy AS number";
	im.className = "copy";
	im.dataset.asn = asnNumber;
	im.addEventListener('click', copyToClipboard);
	return im;
}

function renderAsnCard(asnEntry, bgpurl) {
	const card = document.createElement('div');
	card.className = "card";

	const header = document.createElement('div');
	header.className = "card-header";
	header.appendChild(makeCopyButton(asnEntry.asn));

	const link = document.createElement('a');
	link.href = bgpurl + asnEntry.asn;
	link.target = "_blank";
	link.rel = "noopener";
	link.textContent = "AS" + asnEntry.asn + (asnEntry.asname ? " " + asnEntry.asname : "");
	header.appendChild(link);

	if (asnEntry.country) {
		const country = document.createElement('span');
		country.className = "country";
		country.textContent = asnEntry.country;
		header.appendChild(country);
	}
	card.appendChild(header);

	const meta = document.createElement('div');
	meta.className = "card-meta";
	const metaParts = [];
	if (asnEntry.rir) metaParts.push("RIR: " + asnEntry.rir);
	if (asnEntry.prefixes !== undefined) metaParts.push(asnEntry.prefixes + " prefixes");
	if (asnEntry.asdesc) metaParts.push(asnEntry.asdesc);
	meta.textContent = metaParts.join(" · ");
	card.appendChild(meta);

	if (asnEntry.prefix.length > 0) {
		const prefixes = document.createElement('div');
		prefixes.className = "prefixes";
		asnEntry.prefix.forEach((prefix, index) => {
			if (index > 0) {
				prefixes.appendChild(document.createTextNode("  "));
			}
			const link = document.createElement('a');
			link.href = "https://bgp.tools/prefix/" + encodeURIComponent(prefix);
			link.target = "_blank";
			link.rel = "noopener";
			link.textContent = prefix;
			prefixes.appendChild(link);
		});
		card.appendChild(prefixes);
	}

	const seenLabel = document.createElement('div');
	seenLabel.className = "seen-label";
	seenLabel.textContent = "Seen on this page";
	card.appendChild(seenLabel);

	for (const entry of asnEntry.ips) {
		const row = document.createElement('div');
		row.className = "request";

		const hostname = document.createElement('span');
		hostname.className = "hostname";
		hostname.textContent = entry.hostname || "(unknown)";
		row.appendChild(hostname);

		for (const type of entry.type) {
			const badge = document.createElement('span');
			badge.className = "badge";
			badge.textContent = type;
			row.appendChild(badge);
		}

		const ip = document.createElement('span');
		ip.className = "ip";
		ip.textContent = entry.ip;
		row.appendChild(ip);

		card.appendChild(row);
	}

	return card;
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
	const container = document.querySelector('#asns');

	const tabId = parseInt(window.location.hash.replace('#', ''), 10);
	if (Number.isNaN(tabId)) {
		showMessage(container, "No tab id found in popup URL.");
		return;
	}

	const bgpurlResult = await browser.storage.sync.get("bgpurl");
	const bgpurl = bgpurlResult.bgpurl || "https://bgp.tools/as/";

	const data = await browser.runtime.sendMessage({ type: "getIpData", tabId: tabId });
	if (!data || Object.keys(data).length === 0) {
		showMessage(container, "No requests recorded for this tab yet. Reload the page and try again.");
		return;
	}

	const asn = await getAsnDetails(data);
	const keys = Object.keys(asn);
	if (keys.length === 0) {
		showMessage(container, "No AS number could be determined for the recorded IPs.");
		return;
	}

	keys.sort((a, b) => Number(a) - Number(b));
	for (const key of keys) {
		container.appendChild(renderAsnCard(asn[key], bgpurl));
	}
}

window.addEventListener("load", load, false);
