// Collect the IP addresses seen per tab so the popup can look up
// the originating AS numbers. Cached responses carry no `ip` field
// and are therefore skipped.

var ipData = {};

function getHostname(url) {
	try {
		return new URL(url).hostname;
	} catch (e) {
		return "";
	}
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
	// Cached responses have no ip
	if (!responseDetails.ip) {
		return;
	}

	if (!ipData[tabId]) {
		ipData[tabId] = {};
	}
	// A new main frame navigation resets the collected data
	if (responseDetails.type === "main_frame") {
		ipData[tabId] = {};
	}

	// Firefox may report the ip as a string or as an array
	const ips = Array.isArray(responseDetails.ip) ? responseDetails.ip : [responseDetails.ip];
	for (const ip of ips) {
		if (!ipData[tabId][ip]) {
			ipData[tabId][ip] = {
				"type": [responseDetails.type],
				"hostname": getHostname(responseDetails.url)
			};
		} else if (!ipData[tabId][ip].type.includes(responseDetails.type)) {
			ipData[tabId][ip].type.push(responseDetails.type);
		}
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
	// no async response, but returning true is harmless and future-proof
	return false;
});
