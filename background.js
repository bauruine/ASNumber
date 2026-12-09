// Collect the IP addresses seen per tab so the popup can look up
// the originating AS numbers.
//
// Cached responses carry no `ip` field in webRequest events, so for
// those we fall back to a DNS lookup of the hostname. Data is kept
// across reloads (F5) so cached assets are not lost; it is only
// dropped when the tab is closed.

var ipData = {};

function getHostname(url) {
	try {
		return new URL(url).hostname;
	} catch (e) {
		return "";
	}
}

function addEntry(tabId, ip, type, hostname) {
	if (!ipData[tabId]) {
		ipData[tabId] = {};
	}
	if (!ipData[tabId][ip]) {
		ipData[tabId][ip] = {
			"type": [type],
			"hostname": hostname
		};
	} else if (!ipData[tabId][ip].type.includes(type)) {
		ipData[tabId][ip].type.push(type);
	}
}

// Resolve a hostname to its IP addresses via DNS. Used for cached
// responses, which report no ip in the webRequest event.
function resolveHostname(tabId, hostname, type) {
	if (!hostname || ipData[tabId] && ipHasHostname(tabId, hostname)) {
		return;
	}
	chrome.dns.resolve(hostname, (addresses) => {
		if (chrome.runtime.lastError || !addresses) {
			console.warn(`DNS lookup failed for ${hostname}: ${chrome.runtime.lastError && chrome.runtime.lastError.message}`);
			return;
		}
		for (const address of addresses) {
			addEntry(tabId, address.address, type, hostname);
		}
	});
}

function ipHasHostname(tabId, hostname) {
	const entries = ipData[tabId];
	if (!entries) {
		return false;
	}
	for (const ip in entries) {
		if (entries[ip].hostname === hostname) {
			return true;
		}
	}
	return false;
}

function recordRequest(responseDetails) {
	const tabId = responseDetails.tabId;
	// tabId is -1 for requests not associated with a tab
	if (tabId < 0) {
		return;
	}
	// Only main frame and image requests are interesting for the
	// AS lookup; other subresource types are skipped.
	if (responseDetails.type !== "main_frame" && responseDetails.type !== "image") {
		return;
	}

	const hostname = getHostname(responseDetails.url);

	// Firefox may report the ip as a string or as an array
	const ips = responseDetails.ip
		? (Array.isArray(responseDetails.ip) ? responseDetails.ip : [responseDetails.ip])
		: null;

	if (ips) {
		for (const ip of ips) {
			addEntry(tabId, ip, responseDetails.type, hostname);
		}
	} else {
		// Cached response: no ip reported, resolve via DNS instead
		resolveHostname(tabId, hostname, responseDetails.type);
	}
}

chrome.webRequest.onCompleted.addListener(recordRequest, { urls: ["<all_urls>"] });

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
	if (changeInfo.status === "complete") {
		chrome.pageAction.setTitle({ tabId: tabId, title: "Show ASN" });
		chrome.pageAction.show(tabId);
		chrome.pageAction.setPopup({ tabId: tabId, popup: "popup.html#" + tabId });
	}
});

// Drop collected data when a tab is closed to avoid a memory leak
chrome.tabs.onRemoved.addListener((tabId) => {
	delete ipData[tabId];
});

// Serve the collected data to the popup. getBackgroundPage() is not
// available in current Firefox, so use message passing instead.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	if (message && message.type === "getIpData") {
		sendResponse(ipData[message.tabId] || null);
	}
	return false;
});
