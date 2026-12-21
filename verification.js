let hbLive=null, hbCoords=null;
const originalSignIn=window.signIn;
async function initLive(){
 if(!window.HB_CONFIG)return;
 try{
  const base="https://www.gstatic.com/firebasejs/11.10.0/";
  const [app,auth,fn]=await Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js"),import(base+"firebase-functions.js")]);
  const instance=app.initializeApp(window.HB_CONFIG), a=auth.getAuth(instance), f=fn.getFunctions(instance);
  hbLive={a,call:async(name,data)=>(await fn.httpsCallable(f,name)(data)).data};
  window.signIn=async()=>{try{await auth.signInWithPopup(a,new auth.GoogleAuthProvider());signed=true;save();chooseRole()}catch(e){toast("Google sign-in failed")}};
  window.logout=async()=>{await auth.signOut(a);signed=false;role="";save();closeDialog();navigate("home")};
  auth.onAuthStateChanged(a,async u=>{
    signed=!!u;if(!u){role="";save();return}save();
    try{const rows=await hbLive.call("approvedDirectory");for(const r of rows)if(r.donationUrl&&!samples.some(x=>x.donationUrl===r.donationUrl))samples.push({...r,source:r.donationUrl});if(page==="directory")results()}catch(e){}
  });
 }catch(e){toast("Live configuration could not be loaded")}
}
function portal(){
 return '<div class="page-head"><div class="eyebrow">Organization workspace</div><h1>Orphanage verification</h1><p>Submit organization registration and representative details for review.</p></div>'+
 '<form class="panel" onsubmit="submitPortal(event)"><div class="form-grid">'+
 '<label class="field full">Organization name<input id="org" maxlength="100" required></label>'+
 '<label class="field">Country<select id="orgCountry" required>'+options('')+'</select></label><label class="field">City<input id="orgCity" maxlength="100" required></label>'+
 '<label class="field">Representative name<input id="rep" maxlength="100" required></label><label class="field">Government registration number<input id="reg" maxlength="100" required></label>'+
 '<label class="field">Registering authority<input id="authority" maxlength="150" required></label><label class="field">Government registry URL<input id="registry" type="url" required placeholder="https://"></label>'+
 '<label class="field full">Official donation page URL<input id="donationUrl" type="url" required placeholder="https://"></label>'+
 '<label class="field full">Optional organization UPI ID (private review)<input id="walletId" maxlength="100" placeholder="organization@bank"></label>'+
 '<label class="field full">Current needs<textarea id="orgNeeds" maxlength="1500" required></textarea></label></div>'+
 '<div class="notice">A hosted identity provider checks your government ID and selfie. Organization registration and donation ownership require separate reviewer approval.</div>'+
 '<button class="outline" type="button" onclick="verifyIdentity()">Verify government ID + selfie</button> <button class="outline" type="button" onclick="setOrgLocation()">Set approximate location</button>'+
 '<p id="verifyStatus" class="small">Identity verification not checked.</p><div class="form-actions"><button class="primary" type="submit">Submit for review</button></div></form>';
}
async function verifyIdentity(){
 if(!hbLive||!hbLive.a.currentUser){dialog(dialogHead("Identity verification setup")+'<p>Live ID and selfie verification requires a configured Firebase project and hosted identity provider. This preview does not collect documents.</p><button class="primary" onclick="closeDialog()">Done</button>');return}
 try{let r=await hbLive.call("beginIdentity");if(r.status==="verified"){$("verifyStatus").textContent="Identity verified";return}
 if(r.url&&new URL(r.url).protocol==="https:")location.assign(r.url);
 }catch(e){toast(e.message||"Verification unavailable")}
}
function setOrgLocation(){
 if(!navigator.geolocation){toast("Location unavailable");return}
 navigator.geolocation.getCurrentPosition(p=>{hbCoords={latE2:Math.round(p.coords.latitude*100),lonE2:Math.round(p.coords.longitude*100)};toast("Approximate location set")},()=>toast("Location unavailable"),{timeout:10000});
}
async function submitPortal(e){
 e.preventDefault();
 if(!hbLive){toast("Demo only. Verification backend is not configured.");return}
 if(!hbCoords){toast("Set approximate location first");return}
 try{let status=await hbLive.call("identityStatus");if(status.status!=="verified"){toast("Complete ID and selfie verification first");return}
 await hbLive.call("submitApplication",{name:$("org").value,countryCode:$("orgCountry").value,city:$("orgCity").value,representative:$("rep").value,registration:$("reg").value,authority:$("authority").value,registryUrl:$("registry").value,donationUrl:$("donationUrl").value,needs:$("orgNeeds").value,walletId:$("walletId").value.trim(),...hbCoords});toast("Submitted for organization review");e.target.reset();hbCoords=null;
 }catch(err){toast(err.message||"Submission failed")}
}
function donateOptions(i){
 let x=samples[i];if(!x)return;
 dialog(dialogHead("Donate to "+esc(x.name))+'<p>'+(x.donationUrl?"Continue to the organization’s approved donation page.":"Visit the organization’s public website to check its current donation options. This listing has not been approved by HopeBridge.")+'</p><div class="stack"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(x.donationUrl||x.source)+'">'+(x.donationUrl?"Open donation page":"Visit organization website")+' ↗</a><button class="outline" onclick="closeDialog()">Cancel</button></div>');
}
initLive();

let hbPaymentIndex=-1;
function donateOptions(i){hbPaymentIndex=i;navigate("payment")}
function paymentPage(){
 const x=samples[hbPaymentIndex];
 if(!x)return '<div class="page-head"><h1>Donation checkout</h1><button class="primary" onclick="navigate(\'directory\')">Back to directory</button></div>';
 return '<div class="page-head"><div class="eyebrow">Donation checkout</div><h1>Choose your contribution</h1><p>Review your pledge and continue to the payment provider.</p></div>'+
 '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))"><form class="panel" onsubmit="continuePayment(event)">'+
 '<h3>Amount and wallet</h3><div class="form-grid" style="margin-top:14px">'+
 '<label class="field">Amount<input id="payAmount" type="number" min="100" max="100000" step="1" value="500" required oninput="updateTotal()"></label>'+
 '<label class="field">Currency<select id="payCurrency" onchange="updateTotal()"><option value="INR">INR</option><option value="USD">USD</option></select></label>'+
 '<label class="field full">Payment preference<select id="payMethod" onchange="updateTotal()"><option value="wallet">Digital wallet</option><option value="upi">UPI</option><option value="card">Card</option></select></label></div>'+
 '<div class="notice">Google Pay, Apple Pay, UPI and cards depend on the provider and region. Enter wallet details, card information and PINs only on the provider’s secure page.</div>'+
 '<button class="primary" type="submit">Continue to payment page →</button><button class="plain" type="button" onclick="navigate(\'directory\')">Back</button></form>'+
 '<aside class="panel"><span class="tag">Donation summary</span><h3 style="margin-top:12px">'+esc(x.name)+'</h3><p>'+esc([x.city,x.state,countryName(x.country)].filter(Boolean).join(", "))+'</p>'+
 '<div class="notice" id="payTotal">Pledge · INR 500</div><p>'+(x.id&&hbLive?"Approved organization checkout":"Public listing. You will visit the organization’s own website; your amount and preference will not be transferred.")+'</p></aside></div>';
}
function updateTotal(){
 const a=$("payAmount"),c=$("payCurrency"),m=$("payMethod");
 if(a&&c&&m)$("payTotal").textContent="Pledge · "+c.value+" "+(a.value||"0")+" · "+m.options[m.selectedIndex].text;
}
async function continuePayment(e){
 e.preventDefault();const x=samples[hbPaymentIndex];if(!x)return;
 const amount=Number($("payAmount").value),currency=$("payCurrency").value.toLowerCase(),method=$("payMethod").value;
 if(x.id&&hbLive&&method!=="upi"){
  try{const r=await hbLive.call("createDonationCheckout",{orgId:x.id,amount,currency});
   const u=new URL(r.url);if(u.protocol==="https:"&&u.hostname==="checkout.stripe.com")location.assign(u.href);else toast("Checkout unavailable");
  }catch(err){toast(err.message||"Checkout unavailable")}return
 }
 dialog(dialogHead("Continue to organization website")+'<p>Confirm the amount and payment method on the organization’s website. This preview does not transfer your pledge or collect payment details.</p><div class="stack"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(x.donationUrl||x.source)+'">Open organization website ↗</a><button class="outline" onclick="closeDialog()">Cancel</button></div>');
}
