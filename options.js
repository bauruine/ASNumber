function saveOptions(e) {
  e.preventDefault();
  const input = document.querySelector("#bgpurl");
  const status = document.querySelector("#status");

  let url;
  try {
    url = new URL(input.value);
  } catch (err) {
    status.textContent = "Invalid URL, not saved.";
    status.style.color = "red";
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    status.textContent = "URL must start with http:// or https://, not saved.";
    status.style.color = "red";
    return;
  }

  browser.storage.sync.set({ bgpurl: input.value }).then(() => {
    status.textContent = "Options saved.";
    status.style.color = "green";
    setTimeout(() => { status.textContent = ""; }, 2000);
  });
}

function restoreOptions() {
  function setCurrentChoice(result) {
    document.querySelector("#bgpurl").value = result.bgpurl || "https://bgp.tools/as/";
  }

  function onError(error) {
    console.log(`Error: ${error}`);
  }

  let getting = browser.storage.sync.get("bgpurl");
  getting.then(setCurrentChoice, onError);
}

document.addEventListener("DOMContentLoaded", restoreOptions);
document.querySelector("form").addEventListener("submit", saveOptions);
