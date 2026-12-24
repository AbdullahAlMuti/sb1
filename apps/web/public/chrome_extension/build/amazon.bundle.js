(function() {
	//#region \0rolldown/runtime.js
	var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod), cb = null), mod.exports);
	//#endregion
	//#region common/config.js
	var require_config = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var ExtensionConfig = (() => {
			const WEB_APP_DOMAIN = "https://sellersuit.com";
			const URLS = Object.freeze({
				SUPABASE_URL: "https://ojxzssooylmydystjvdo.supabase.co",
				SUPABASE_FUNCTIONS: "https://ojxzssooylmydystjvdo.supabase.co/functions/v1",
				WEB_APP_BASE: WEB_APP_DOMAIN,
				WEB_APP_AUTH: `${WEB_APP_DOMAIN}/auth`,
				WEB_APP_DASHBOARD: `${WEB_APP_DOMAIN}/dashboard`,
				LOCAL_BACKEND: WEB_APP_DOMAIN,
				AI_REMOVE_BG: `${WEB_APP_DOMAIN}/v1/ai/remove-bg`
			});
			const API_KEYS = Object.freeze({ SUPABASE_ANON: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qeHpzc29veWxteWR5c3RqdmRvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYzMzY3NTgsImV4cCI6MjA4MTkxMjc1OH0.lQcFC2HryZamOEbGYONHpY37K0kTK4OOAa9MlluV7Dc" });
			const TIMING = Object.freeze({
				AUTH_CHECK_INTERVAL: 300 * 1e3,
				AUTH_GRACE_PERIOD: 1800 * 1e3,
				SETTINGS_SYNC_INTERVAL: 1800 * 1e3,
				AUTO_ORDER_POLL_INTERVAL: 300 * 1e3,
				REQUEST_TIMEOUT: 3e4,
				AUTH_REQUEST_TIMEOUT: 15e3,
				BASE_RETRY_DELAY: 1e3,
				MAX_RETRIES: 3,
				TOAST_DURATION: 3e3,
				DEBOUNCE_DELAY: 300,
				UI_ANIMATION_DURATION: 300
			});
			const constants = typeof ExtensionConstants !== "undefined" ? ExtensionConstants : {};
			const STORAGE_KEYS = constants.STORAGE_KEYS || {};
			const ACTIONS = constants.ACTIONS || {};
			const AMAZON_SELECTORS = constants.AMAZON_SELECTORS || {};
			const IMAGE_CONFIG = constants.IMAGE_CONFIG || {};
			const LOG_PREFIXES = constants.LOG_PREFIXES || {};
			const FEATURES = Object.freeze({
				DEBUG_MODE: false,
				ENABLE_CACHING: true,
				ENABLE_AUTO_ORDERS: false,
				ENABLE_ANALYTICS: true,
				ENABLE_SYNC_QUEUE: true,
				EXTENSION_NEW_AUTH_ENABLED: true,
				EXTENSION_LEGACY_FALLBACK_ENABLED: false,
				EXTENSION_PAIRING_FALLBACK_ENABLED: true,
				EXTENSION_AUTO_CONNECT_ENABLED: false
			});
			/**
			* Get full Supabase function URL
			* @param {string} functionName - Edge function name
			* @returns {string} Full URL
			*/
			function getSupabaseFunctionUrl(functionName) {
				return `${URLS.SUPABASE_FUNCTIONS}/${functionName}`;
			}
			/**
			* Get Supabase REST URL for a table
			* @param {string} table - Table name
			* @param {string} query - Optional query string
			* @returns {string} Full URL
			*/
			function getSupabaseRestUrl(table, query = "") {
				return `${URLS.SUPABASE_URL}/rest/v1/${table}${query ? "?" + query : ""}`;
			}
			/**
			* Check if a feature is enabled
			* @param {string} featureName - Feature name
			* @returns {boolean}
			*/
			function isFeatureEnabled(featureName) {
				return FEATURES[featureName] === true;
			}
			/**
			* Get timing value with optional multiplier
			* @param {string} key - Timing key
			* @param {number} multiplier - Optional multiplier
			* @returns {number}
			*/
			function getTiming(key, multiplier = 1) {
				return (TIMING[key] || 1e3) * multiplier;
			}
			return Object.freeze({
				URLS,
				API_KEYS,
				TIMING,
				STORAGE_KEYS,
				ACTIONS,
				AMAZON_SELECTORS,
				IMAGE_CONFIG,
				FEATURES,
				LOG_PREFIXES,
				getSupabaseFunctionUrl,
				getSupabaseRestUrl,
				isFeatureEnabled,
				getTiming
			});
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = ExtensionConfig;
		if (typeof self !== "undefined") self.ExtensionConfig = ExtensionConfig;
		if (typeof window !== "undefined") window.ExtensionConfig = ExtensionConfig;
	}));
	//#endregion
	//#region common/html-sanitizer.js
	var require_html_sanitizer = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		(function() {
			"use strict";
			const DANGEROUS_TAGS = [
				"script",
				"iframe",
				"object",
				"embed",
				"link",
				"meta",
				"style",
				"base",
				"form"
			];
			const URL_ATTRS = [
				"href",
				"src",
				"xlink:href",
				"action",
				"formaction"
			];
			function isUnsafeUrl(value) {
				if (!value) return false;
				const v = String(value).replace(/[\u0000- ]+/g, "").toLowerCase();
				return v.startsWith("javascript:") || v.startsWith("data:") || v.startsWith("vbscript:");
			}
			function scrub(root) {
				root.querySelectorAll(DANGEROUS_TAGS.join(",")).forEach((el) => el.remove());
				root.querySelectorAll("*").forEach((el) => {
					for (const attr of Array.from(el.attributes)) {
						const name = attr.name.toLowerCase();
						if (name.startsWith("on")) {
							el.removeAttribute(attr.name);
							continue;
						}
						if (URL_ATTRS.includes(name) && isUnsafeUrl(attr.value)) {
							el.removeAttribute(attr.name);
							continue;
						}
						if (name === "style" && /expression\s*\(|url\s*\(\s*['"]?\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
					}
				});
			}
			function sanitizeHtml(html) {
				if (html == null) return "";
				const input = String(html);
				try {
					if (typeof DOMParser === "undefined") return input.replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[\s\S]*?>[\s\S]*?<\s*\/\s*\1\s*>/gi, "").replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)\b[^>]*>/gi, "").replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
					const doc = new DOMParser().parseFromString(input, "text/html");
					scrub(doc.body);
					return doc.body.innerHTML;
				} catch (e) {
					return input.replace(/[<>&"']/g, (c) => ({
						"<": "&lt;",
						">": "&gt;",
						"&": "&amp;",
						"\"": "&quot;",
						"'": "&#39;"
					})[c]);
				}
			}
			const api = {
				sanitizeHtml,
				isUnsafeUrl
			};
			const g = typeof globalThis !== "undefined" && globalThis || typeof self !== "undefined" && self || typeof window !== "undefined" && window || null;
			if (g) g.SSSanitizer = api;
			if (typeof module !== "undefined" && module.exports) module.exports = api;
		})();
	}));
	//#endregion
	//#region common/title-quality.js
	var require_title_quality = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		(function(root) {
			"use strict";
			const MAX = 80;
			const SHORT = 40;
			const SUPPLIERS = [
				"amazon",
				"walmart",
				"aliexpress",
				"alibaba",
				"temu",
				"prime"
			];
			const PROMO = [
				"free shipping",
				"fast shipping",
				"free delivery",
				"best seller",
				"best price",
				"hot sale",
				"on sale",
				"sale",
				"best",
				"cheap",
				"cheapest",
				"wow",
				"look",
				"l@@k",
				"must have",
				"amazing",
				"new arrival",
				"limited time",
				"100%",
				"guaranteed",
				"top rated",
				"#1"
			];
			const CONNECTORS = [
				"and",
				"with",
				"for",
				"of",
				"the",
				"a",
				"an",
				"in",
				"on",
				"to",
				"by",
				"or",
				"&"
			];
			function _words(t) {
				return String(t || "").split(/\s+/).filter(Boolean);
			}
			function _escape(s) {
				return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			}
			function _found(text, phrases) {
				const lower = " " + String(text).toLowerCase() + " ";
				return phrases.filter((p) => new RegExp(`(^|[^a-z0-9])${_escape(p)}([^a-z0-9]|$)`, "i").test(lower));
			}
			/**
			* @param {string} title
			* @returns {{ length:number, max:number, counter:string, level:'ok'|'warn'|'over',
			*            tips:Array<{key:string, level:'warn'|'block', message:string}> }}
			*/
			function check(title) {
				const text = String(title || "").replace(/\s+/g, " ").trim();
				const length = text.length;
				const tips = [];
				const add = (key, level, message) => tips.push({
					key,
					level,
					message
				});
				if (!text) {
					add("empty", "block", "Add a title — eBay requires one.");
					return {
						length: 0,
						max: MAX,
						counter: `0 / ${MAX}`,
						level: "over",
						tips
					};
				}
				if (length > MAX) add("length", "block", `${length - MAX} characters over eBay's ${MAX}-character limit — it will be cut.`);
				const suppliers = _found(text, SUPPLIERS);
				if (suppliers.length) add("supplier", "block", `Remove the supplier name (${suppliers.join(", ")}) — buyers should not see where you source.`);
				const promo = _found(text, PROMO).sort((a, b) => b.length - a.length).filter((p, i, all) => !all.slice(0, i).some((longer) => longer.includes(p)));
				if (promo.length) add("promo", "warn", `Promotional wording (${promo.join(", ")}) does not help search and breaks eBay's title guidance.`);
				const words = _words(text);
				const letters = words.filter((w) => /[a-zA-Z]{5,}/.test(w));
				const shouted = letters.filter((w) => w === w.toUpperCase() && /[A-Z]{5,}/.test(w));
				if (letters.length >= 3 && shouted.length / letters.length > .5) add("caps", "warn", "Avoid ALL CAPS — use Title Case.");
				if (/([!*~@#^=_])\1{1,}|[!]{1}\s*[!]/.test(text) || /[*~^]{1}/.test(text)) add("symbols", "warn", "Remove decorative symbols (!!!, ***, ~) — they waste characters.");
				const counts = {};
				words.forEach((w) => {
					const k = w.toLowerCase().replace(/[^a-z0-9]/g, "");
					if (k.length >= 4) counts[k] = (counts[k] || 0) + 1;
				});
				const repeated = Object.keys(counts).filter((k) => counts[k] >= 3);
				if (repeated.length) add("repeat", "warn", `"${repeated[0]}" appears ${counts[repeated[0]]} times — repeating a word does not improve ranking.`);
				const last = (words[words.length - 1] || "").toLowerCase().replace(/[^a-z&]/g, "");
				if (CONNECTORS.includes(last) || /[,\-–—/]$/.test(text)) add("dangling", "warn", "The title ends mid-phrase — finish it or trim the last word.");
				if (length < SHORT && length <= MAX) add("short", "warn", `Only ${length} characters — add brand, key feature, size or colour (aim for 60–${MAX}).`);
				const level = tips.some((t) => t.level === "block") ? "over" : tips.length ? "warn" : "ok";
				return {
					length,
					max: MAX,
					counter: `${length} / ${MAX}`,
					level,
					tips
				};
			}
			/** Cut to eBay's limit at a word boundary, never leaving a dangling connector or punctuation. */
			function trimToLimit(title, max) {
				const limit = max || MAX;
				let t = String(title || "").replace(/\s+/g, " ").trim();
				if (t.length <= limit) return t;
				t = t.slice(0, limit + 1);
				const cut = t.lastIndexOf(" ");
				t = (cut > limit * .5 ? t.slice(0, cut) : t.slice(0, limit)).trim();
				for (let guard = 0; guard < 6; guard++) {
					const before = t;
					t = t.replace(/[\s,;:\-–—/&|]+$/, "");
					const m = t.match(/\s(\S+)$/);
					if (m && CONNECTORS.includes(m[1].toLowerCase())) t = t.slice(0, m.index);
					if (t === before) break;
				}
				return t.trim();
			}
			const api = {
				check,
				trimToLimit,
				MAX
			};
			root.SSTitleQuality = api;
			if (typeof module !== "undefined" && module.exports) module.exports = api;
		})(typeof window !== "undefined" ? window : globalThis);
	}));
	//#endregion
	//#region common/listing-readiness.js
	var require_listing_readiness = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		(function(root) {
			"use strict";
			const EBAY_TITLE_MAX = 80;
			function _num(v) {
				if (v === null || v === void 0) return 0;
				const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^\d.-]/g, ""));
				return Number.isFinite(n) ? n : 0;
			}
			/** Turn SSPricingApply's reason (+ last rule-sync status) into one actionable sentence. */
			function describePricingIssue(issue) {
				const fallback = "No eBay price — check Supplier Pricing in the dashboard";
				if (!issue || !issue.reason) return fallback;
				const sync = issue.sync;
				switch (issue.reason) {
					case "rule_disabled": return "No eBay price — pricing for this supplier is disabled in Supplier Pricing";
					case "unsupported_currency": return "No eBay price — the supplier price is not in USD";
					case "no_valid_raw_price": return "No eBay price — the supplier price could not be read from the page";
					case "no_rule_synced":
						if (!sync) return "No eBay price — pricing rules have not synced yet. Open Supplier Pricing in the dashboard, save, and scan again";
						if (sync.ok) {
							const keys = Array.isArray(sync.supplierKeys) ? sync.supplierKeys : [];
							return keys.length ? `No eBay price — this account has no Amazon rule (rules found for: ${keys.join(", ")}). Is the extension logged in to the same account as the dashboard?` : "No eBay price — this account has no pricing rules. Open Supplier Pricing in the dashboard and save. Is the extension logged in to the same account?";
						}
						if (sync.reason === "not_logged_in") return "No eBay price — the extension is not logged in to SellerSuit. Open the dashboard and log in";
						if (sync.reason === "network") return "No eBay price — could not reach SellerSuit to load your pricing rules";
						if (sync.reason === "http") return `No eBay price — pricing rules could not be loaded (HTTP ${sync.status}${sync.message ? ": " + sync.message : ""})`;
						return fallback;
					default: return fallback;
				}
			}
			function _sellableVariants(product) {
				return (Array.isArray(product.variants) ? product.variants : []).filter((v) => v && v.isDeleted !== true && v.deleted !== true && v.inStock !== false && v.priceVerified !== false);
			}
			/**
			* @param {object} product normalized, priced product (panel state)
			* @returns {{ ready: boolean, items: Array<{key:string, ok:boolean, level:'ok'|'warn'|'block', message:string}> }}
			*   level 'block' makes ready=false; 'warn' is shown but does not block.
			*/
			function check(product) {
				const items = [];
				const add = (key, level, message) => items.push({
					key,
					ok: level === "ok",
					level,
					message
				});
				if (!product || typeof product !== "object") {
					add("product", "block", "No product scanned yet");
					return {
						ready: false,
						items
					};
				}
				const title = String(product.title || "").trim();
				if (!title) add("title", "block", "Title is missing");
				else if (title.length > EBAY_TITLE_MAX) add("title", "warn", `Title is ${title.length} characters — it will be shortened to ${EBAY_TITLE_MAX} for eBay`);
				else add("title", "ok", `Title OK (${title.length}/${EBAY_TITLE_MAX})`);
				const images = (Array.isArray(product.images) ? product.images : []).filter((u) => typeof u === "string" && /^https?:\/\//.test(u));
				if (images.length === 0) add("images", "block", "No product images were found");
				else if (images.length < 3) add("images", "warn", `Only ${images.length} image${images.length === 1 ? "" : "s"} found`);
				else add("images", "ok", `${images.length} images`);
				const condition = String(product.condition || "New");
				if (!/^new$/i.test(condition)) add("condition", "block", `This supplier item is ${condition} — SellerSuit lists items as New only`);
				const currency = String(product.currency || "USD").toUpperCase();
				if (/^[A-Z]{3}$/.test(currency) && currency !== "USD") add("currency", "block", `Supplier price is in ${currency} — only USD can be priced`);
				const all = Array.isArray(product.variants) ? product.variants : [];
				if (!!product.hasVariants && all.length > 1) {
					const sellable = _sellableVariants(product);
					const unverified = all.filter((v) => v && v.priceVerified === false).length;
					const unpriced = sellable.filter((v) => !(_num(v.ebayPrice) > 0 || _num(v.finalPrice) > 0)).length;
					if (sellable.length === 0) add("variants", "block", "No variation has a verified price and stock");
					else if (unverified > 0) add("variants", "warn", `${sellable.length} of ${all.length} variations will be listed — ${unverified} had no readable price and are left out`);
					else add("variants", "ok", `${sellable.length} variations`);
					if (sellable.length > 0 && unpriced > 0) add("price", "block", product.pricingIssue ? describePricingIssue(product.pricingIssue) : `${unpriced} variation${unpriced === 1 ? " has" : "s have"} no eBay price — check Supplier Pricing in the dashboard`);
					else if (sellable.length > 0) {
						const underCost = sellable.filter((v) => {
							if (v.price_source === "manual" || product.price_source === "manual") return false;
							const cost = _num(v.raw_supplier_price) || _num(v.price);
							const sell = _num(v.ebayPrice) || _num(v.finalPrice);
							return cost > 0 && sell <= cost;
						}).length;
						if (underCost > 0) add("price", "block", `${underCost} variation${underCost === 1 ? " is" : "s are"} priced at or below the supplier price — recalculate or set the price manually`);
						else add("price", "ok", "All listed variations are priced");
					}
				} else {
					const supplier = _num(product.raw_supplier_price) || _num(product.supplierPrice) || _num(product.price);
					const final = _num(product.ebayFinalPrice) || _num(product.finalPrice);
					if (!(supplier > 0)) add("price", "block", "Supplier price could not be read from the page");
					else if (!(final > 0)) add("price", "block", describePricingIssue(product.pricingIssue));
					else if (final <= supplier && product.price_source !== "manual") add("price", "block", "eBay price is not above the supplier price");
					else add("price", "ok", `eBay price $${final.toFixed(2)}`);
				}
				if (product.shippingCost === null || product.shippingCost === void 0) add("shipping", "warn", "Supplier shipping cost was not shown on the page — it is not included in the price");
				else if (_num(product.shippingCost) > 0) add("shipping", "ok", `Supplier shipping $${_num(product.shippingCost).toFixed(2)} is included in the price`);
				if (product.variantScanBlocked) add("scan", "warn", "Amazon throttled the variation scan — solve any CAPTCHA on Amazon and scan again for the rest");
				return {
					ready: !items.some((i) => i.level === "block"),
					items
				};
			}
			/** First blocking item for a product, or null when it is ready to list. */
			function firstBlock(product) {
				return check(product).items.find((i) => i.level === "block") || null;
			}
			const api = {
				check,
				firstBlock,
				describePricingIssue,
				EBAY_TITLE_MAX
			};
			root.SSListingReadiness = api;
			if (typeof module !== "undefined" && module.exports) module.exports = api;
		})(typeof window !== "undefined" ? window : globalThis);
	}));
	require_config();
	require_html_sanitizer();
	require_title_quality();
	require_listing_readiness();
	function _ssxSanitizeHtml(html) {
		if (html == null) return "";
		if (typeof SSSanitizer !== "undefined") return SSSanitizer.sanitizeHtml(html);
		try {
			const doc = new DOMParser().parseFromString(String(html), "text/html");
			doc.body.querySelectorAll("script,iframe,object,embed,link,meta,style,base,form").forEach((el) => el.remove());
			doc.body.querySelectorAll("*").forEach((el) => {
				for (const attr of Array.from(el.attributes)) {
					const name = attr.name.toLowerCase();
					const value = String(attr.value).replace(/\s+/g, "").toLowerCase();
					if (name.startsWith("on")) el.removeAttribute(attr.name);
					else if ([
						"href",
						"src",
						"action",
						"formaction"
					].includes(name) && (value.startsWith("javascript:") || value.startsWith("data:") || value.startsWith("vbscript:"))) el.removeAttribute(attr.name);
				}
			});
			return doc.body.innerHTML;
		} catch {
			return String(html).replace(/[<>&"']/g, (char) => ({
				"<": "&lt;",
				">": "&gt;",
				"&": "&amp;",
				"\"": "&quot;",
				"'": "&#39;"
			})[char]);
		}
	}
	function _ssxCleanFloat(val) {
		if (val === null || val === void 0) return 0;
		if (typeof val === "number") return val;
		const cleaned = String(val).replace(/[^\d.-]/g, "");
		const parsed = parseFloat(cleaned);
		return isNaN(parsed) ? 0 : parsed;
	}
	var _SSX_ATTR_PRIORITY = [
		"color",
		"size",
		"style",
		"pattern",
		"material",
		"capacity",
		"model",
		"pack",
		"flavor",
		"scent"
	];
	/** Text of an option value, which is a string or an object such as { productName }. */
	function _ssxAttrToString(val) {
		if (val == null) return "";
		if (typeof val === "object") return val.productName || val.value || val.name || "";
		return String(val);
	}
	/** The option to show in bold (primary) and all options as label/value pairs (chips). */
	function _ssxVariantDetails(attrs) {
		const entries = Object.entries(attrs || {}).map(([label, value]) => [label, _ssxAttrToString(value)]).filter(([, value]) => value);
		if (entries.length === 0) return {
			primary: "—",
			chips: []
		};
		let primaryIdx = -1;
		for (const pri of _SSX_ATTR_PRIORITY) {
			primaryIdx = entries.findIndex(([label]) => label.toLowerCase().includes(pri));
			if (primaryIdx !== -1) break;
		}
		if (primaryIdx === -1) primaryIdx = 0;
		return {
			primary: entries[primaryIdx][1],
			chips: entries
		};
	}
	/** Formats a number or price text as "$12.34". */
	function _ssxMoney(amount) {
		return "$" + _ssxCleanFloat(amount).toFixed(2);
	}
	function _ssxText(id, val) {
		const el = document.getElementById(id);
		if (el) el.textContent = val;
	}
	function _ssxSupplierMeta(supplier) {
		if (window.SSSupplierRegistry?.getMeta) return window.SSSupplierRegistry.getMeta(supplier);
		const name = String(supplier || "");
		return {
			displayName: name ? name.charAt(0).toUpperCase() + name.slice(1) : "Supplier",
			idLabel: "ID"
		};
	}
	function _ssxImg(id, url) {
		const el = document.getElementById(id);
		if (el) {
			el.src = url || "";
			el.style.visibility = url ? "visible" : "hidden";
		}
	}
	function _saveExtEdits() {
		chrome.storage.local.get(["currentProduct"], (result) => {
			const product = result.currentProduct || {};
			const titleField = document.getElementById("ext-title");
			const priceField = document.getElementById("ext-price");
			const skuField = document.getElementById("ext-sku");
			const quantityField = document.getElementById("ext-qty");
			if (titleField && titleField.value) product.title = titleField.value;
			if (priceField && priceField.value && _ssxCleanFloat(priceField.value) > 0) {
				const newPrice = _ssxCleanFloat(priceField.value);
				if (newPrice !== _ssxCleanFloat(product.finalPrice)) product.price_source = "manual";
				product.finalPrice = newPrice;
			}
			if (skuField && skuField.value) product.ebaySku = skuField.value;
			if (quantityField && quantityField.value) product.quantity = parseInt(quantityField.value, 10) || 1;
			document.querySelectorAll("#ext-specs input[data-spec-key]").forEach((inp) => {
				if (!product.specs) product.specs = {};
				product.specs[inp.dataset.specKey] = inp.value;
			});
			chrome.storage.local.set({ currentProduct: product });
		});
	}
	function ssxValidateUpload(input) {
		const fields = input || {};
		const errors = [];
		if (!String(fields.title || "").trim()) errors.push({
			field: "title",
			message: "Add a title before uploading."
		});
		if (!String(fields.sku || "").trim()) errors.push({
			field: "sku",
			message: "Add a SKU before uploading."
		});
		if (fields.isSingle) {
			const price = _ssxCleanFloat(fields.finalPrice) || 0;
			const cost = _ssxCleanFloat(fields.supplierPrice) || 0;
			if (!(price > 0)) errors.push({
				field: "price",
				message: fields.pricingMessage ? `${fields.pricingMessage}. You can also type the eBay price here.` : "Enter an eBay price — none was calculated for this product."
			});
			else if (cost > 0 && price <= cost && fields.priceSource !== "manual") errors.push({
				field: "price",
				message: `eBay price $${price.toFixed(2)} is not above the supplier price $${cost.toFixed(2)}.`
			});
		} else {
			const all = Array.isArray(fields.variants) ? fields.variants : [];
			const rows = [];
			let sellable = 0;
			all.forEach((variant, idx) => {
				if (!variant || variant.isDeleted === true || variant.deleted === true || variant.inStock === false || variant.priceVerified === false) return;
				sellable++;
				if (!((_ssxCleanFloat(variant.ebayFinalPrice) || _ssxCleanFloat(variant.ebayPrice) || _ssxCleanFloat(variant.finalPrice) || 0) > 0)) rows.push(idx);
			});
			if (sellable === 0) errors.push({
				field: "variants",
				rows: [],
				message: "No variation can be listed — each one is out of stock, removed, or has no verified price."
			});
			else if (rows.length) errors.push({
				field: "variants",
				rows,
				message: `${rows.length} variation${rows.length === 1 ? " has" : "s have"} no eBay price` + (fields.pricingMessage ? ` (${fields.pricingMessage})` : "") + ". Enter the price in the highlighted rows."
			});
		}
		return {
			ok: errors.length === 0,
			errors
		};
	}
	/** Why there is no calculated price, in the seller's words (null when unknown). */
	function _ssxPricingMessage(product) {
		try {
			if (product && product.pricingIssue && window.SSListingReadiness && window.SSListingReadiness.describePricingIssue) return window.SSListingReadiness.describePricingIssue(product.pricingIssue);
		} catch (_) {}
		return null;
	}
	/** Show (or clear, when errors is empty) the editor's inline error banner + field highlights. */
	function _ssxShowUploadErrors(errors) {
		const host = document.getElementById("ss-extended-editor");
		if (!host) return;
		let box = document.getElementById("ssx-upload-errors");
		document.querySelectorAll(".ssx-field-error").forEach((el) => el.classList.remove("ssx-field-error"));
		document.querySelectorAll(".ssx-row-error").forEach((el) => el.classList.remove("ssx-row-error"));
		if (!errors || !errors.length) {
			if (box) box.remove();
			return;
		}
		if (!box) {
			box = document.createElement("div");
			box.id = "ssx-upload-errors";
			box.className = "ssx-inline-alert";
			box.setAttribute("role", "alert");
			const topbar = host.querySelector(".ssx-topbar");
			if (topbar && topbar.nextSibling) host.insertBefore(box, topbar.nextSibling);
			else host.prepend(box);
		}
		box.textContent = "";
		const title = document.createElement("strong");
		title.textContent = "Not uploaded — fix this first:";
		box.appendChild(title);
		const list = document.createElement("ul");
		errors.forEach((error) => {
			const item = document.createElement("li");
			item.textContent = error.message;
			list.appendChild(item);
		});
		box.appendChild(list);
		const mark = (id) => {
			const el = document.getElementById(id);
			if (el) el.classList.add("ssx-field-error");
			return el;
		};
		let focusEl = null;
		errors.forEach((error) => {
			if (error.field === "price") focusEl = focusEl || mark("ssx-single-ebay");
			if (error.field === "sku") focusEl = focusEl || mark("ssx-single-sku");
			if (error.field === "title") mark("ai-generated-title");
			if (error.field === "variants") {
				const trs = document.querySelectorAll("#ssx-var-rows tr");
				(error.rows || []).forEach((rowIdx) => {
					const rowEl = Array.from(trs).find((row) => String(row.dataset.index) === String(rowIdx)) || trs[rowIdx];
					if (rowEl) rowEl.classList.add("ssx-row-error");
				});
			}
		});
		try {
			box.scrollIntoView({
				block: "nearest",
				behavior: "smooth"
			});
		} catch (_) {}
		if (focusEl && typeof focusEl.focus === "function") focusEl.focus();
	}
	/** Collects the edited fields, validates them, and asks the background script to upload to eBay. */
	async function _handleSidebarUpload() {
		const btn = document.getElementById("opti-list-btn") || document.querySelector("[id=\"opti-list-btn\"]");
		if (btn) {
			btn.disabled = true;
			btn.textContent = "Uploading…";
		}
		try {
			_saveExtEdits();
			await new Promise((resolve) => setTimeout(resolve, 80));
			let draft = null;
			if (typeof window.SSListingDraft !== "undefined") draft = await window.SSListingDraft.getDraft();
			const result = await chrome.storage.local.get([
				"currentProduct",
				"selectedEbayTitle",
				"selectedEbayDescription",
				"generatedAt",
				"selectedDescriptionTimestamp"
			]);
			const product = result.currentProduct || {};
			const scannedAt = product.lastScannedAt || product.scrapedAt || 0;
			const storedTitleFresh = !scannedAt || (result.generatedAt || 0) >= scannedAt;
			const storedDescFresh = !scannedAt || (result.selectedDescriptionTimestamp || 0) >= scannedAt;
			const scrapedTitle = (product.title || "").trim();
			const extTitleRaw = document.getElementById("ext-title")?.value?.trim() || "";
			const extTitle = extTitleRaw && extTitleRaw !== scrapedTitle ? extTitleRaw : "";
			const aiTitleText = document.getElementById("ai-generated-title")?.textContent?.trim() || "";
			const aiTitle = aiTitleText && !aiTitleText.startsWith("Click AI Generate") && aiTitleText !== scrapedTitle ? aiTitleText : "";
			const draftTitle = draft && draft.title;
			const storedAiTitle = storedTitleFresh ? result.selectedEbayTitle || "" : "";
			const finalTitle = extTitle || aiTitle || draftTitle || storedAiTitle || scrapedTitle || "";
			const titleSource = extTitle ? "manual" : aiTitle || !draftTitle && storedAiTitle ? "ai" : draftTitle ? draft.title_source || "scraped" : "scraped";
			const extSku = document.getElementById("ext-sku")?.value?.trim();
			const draftSku = draft && draft.sku;
			const sku = extSku || product.ebaySku || draftSku || "";
			const skuSource = extSku ? "manual" : product.ebaySku ? product.sku_source || "generated" : draftSku ? draft.sku_source || "generated" : "generated";
			const extPriceStr = document.getElementById("ext-price")?.value?.trim();
			const extPrice = _ssxCleanFloat(extPriceStr) || 0;
			const storedPrice = _ssxCleanFloat(product.finalPrice) || 0;
			const draftFinalPrice = draft && draft.pricing && _ssxCleanFloat(draft.pricing.finalPrice) || 0;
			const finalPrice = extPrice > 0 ? extPrice : storedPrice || draftFinalPrice || 0;
			const priceSource = extPrice > 0 && extPrice !== storedPrice ? "manual" : product.price_source || (draftFinalPrice ? draft.price_source || "calculated" : "calculated");
			const aiDescription = storedDescFresh ? result.selectedEbayDescription || "" : "";
			const description = aiDescription || draft && draft.description || product.description || "";
			const descSource = aiDescription ? "ai" : draft && draft.description ? draft.description_source || "scraped" : "scraped";
			const images = Array.isArray(product.images) && product.images.length > 0 ? product.images : draft && draft.images || [];
			console.log("[SS Upload] title_source:", titleSource, "| title:", finalTitle.slice(0, 60));
			console.log("[SS Upload] price_source:", priceSource, "| finalPrice:", finalPrice);
			console.log("[SS Upload] sku_source:", skuSource, "| sku:", sku);
			console.log("[SS Upload] description_source:", descSource, "| desc length:", description.length);
			console.log("[SS Upload] images count:", images.length);
			const _check = ssxValidateUpload({
				title: finalTitle,
				sku,
				isSingle: product.isSingleMode || product.mode === "single" || !Array.isArray(product.variants) || product.variants.length <= 1,
				finalPrice,
				supplierPrice: _ssxCleanFloat(product.raw_supplier_price) || _ssxCleanFloat(product.price) || 0,
				priceSource,
				variants: product.variants,
				pricingMessage: _ssxPricingMessage(product)
			});
			_ssxShowUploadErrors(_check.errors);
			if (!_check.ok) {
				console.warn("[SS Upload] blocked in editor:", _check.errors.map((error) => error.message).join(" | "));
				if (btn) {
					btn.disabled = false;
					btn.textContent = "Upload";
				}
				return;
			}
			const uploadProduct = {
				...product,
				title: finalTitle,
				description,
				images,
				ebaySku: sku,
				supplierPrice: _ssxCleanFloat(product.price) || 0,
				ebayFinalPrice: finalPrice || _ssxCleanFloat(product.finalPrice) || 0,
				finalPrice: finalPrice || product.finalPrice || 0,
				price_source: priceSource,
				title_source: titleSource,
				description_source: descSource,
				sku_source: skuSource,
				useStoredWatermarkedImages: false
			};
			if (Array.isArray(product.variants)) uploadProduct.variants = product.variants.map((variant) => ({
				...variant,
				supplierPrice: _ssxCleanFloat(variant.price) || 0,
				ebayFinalPrice: _ssxCleanFloat(variant.ebayPrice) || _ssxCleanFloat(variant.finalPrice) || 0
			}));
			const { autoEditEnabled } = await chrome.storage.local.get("autoEditEnabled");
			if (autoEditEnabled) {
				if (titleSource === "scraped") uploadProduct.useAiTitle = true;
				if (descSource === "scraped") uploadProduct.useAiDescription = true;
			}
			chrome.runtime.sendMessage({
				action: "import_ebay",
				product: uploadProduct,
				uploadType: "classic"
			});
			if (btn) btn.textContent = "Opening eBay…";
			setTimeout(() => {
				if (btn) {
					btn.disabled = false;
					btn.textContent = "Upload";
				}
			}, 3e3);
		} catch (err) {
			console.error("[SidebarUpload] error:", err);
			if (btn) {
				btn.disabled = false;
				btn.textContent = "Upload";
			}
		}
	}
	/** Draws one table row per variation; edits are written straight to storage. */
	function _ssxRenderVariantRows(variants, product) {
		const tbody = document.getElementById("ssx-var-rows");
		if (!tbody) return;
		tbody.innerHTML = "";
		variants.forEach((variant, idx) => {
			const det = _ssxVariantDetails(variant.attrs);
			const supplier = _ssxCleanFloat(variant.raw_supplier_price ?? variant.price) || 0;
			const ebay = _ssxCleanFloat(variant.finalPrice) || 0;
			const profit = ebay - supplier;
			const profitPct = supplier > 0 ? profit / supplier * 100 : 0;
			const stock = variant.quantity != null ? variant.quantity : 1;
			const _skuParent = product.sourceId || product.parentAsin || product.asin || product.productId || "";
			const sku = variant.sku || variant.ebaySku || (window.SSSkuEngine ? window.SSSkuEngine.buildReadable(_skuParent, variant.attrs, window.SSSkuEngine.prefixFor && window.SSSkuEngine.prefixFor(product.supplier)) : _skuParent + (Object.values(variant.attrs || {}).map((option) => (option && typeof option === "object" ? option.productName : option) || "").join("-") || "") || "—");
			const row = document.createElement("tr");
			row.dataset.index = String(idx);
			const tdImg = document.createElement("td");
			const img = document.createElement("img");
			img.className = "ssx-row-img";
			img.src = variant.img || (Array.isArray(product.images) ? product.images[0] : "") || "";
			img.alt = det.primary;
			img.onerror = () => {
				img.style.visibility = "hidden";
			};
			tdImg.appendChild(img);
			const tdDet = document.createElement("td");
			const wrap = document.createElement("div");
			wrap.className = "ssx-vd";
			const prim = document.createElement("span");
			prim.className = "ssx-vd-primary";
			prim.textContent = det.primary;
			wrap.appendChild(prim);
			det.chips.forEach(([label, val]) => {
				const chip = document.createElement("span");
				chip.className = "ssx-vd-chip";
				chip.textContent = `${label}: ${val}`;
				wrap.appendChild(chip);
			});
			tdDet.appendChild(wrap);
			const tdSup = document.createElement("td");
			tdSup.className = "ssx-cell-price";
			tdSup.textContent = _ssxMoney(supplier);
			const tdEbay = document.createElement("td");
			tdEbay.className = "ssx-cell-ebay";
			const ebayInp = document.createElement("input");
			ebayInp.type = "text";
			ebayInp.inputMode = "decimal";
			ebayInp.value = ebay ? ebay.toFixed(2) : "";
			const tdProfit = document.createElement("td");
			tdProfit.className = "ssx-cell-profit";
			tdProfit.textContent = `${_ssxMoney(profit)} (${profitPct.toFixed(1)}%)`;
			ebayInp.addEventListener("input", () => {
				const val = _ssxCleanFloat(ebayInp.value) || 0;
				variant.finalPrice = val;
				variant.ebayPrice = val;
				variant.price_source = "manual";
				const newProfit = val - supplier;
				const newProfitPct = supplier > 0 ? newProfit / supplier * 100 : 0;
				tdProfit.textContent = `${_ssxMoney(newProfit)} (${newProfitPct.toFixed(1)}%)`;
				chrome.storage.local.set({ currentProduct: product });
			});
			tdEbay.appendChild(ebayInp);
			const tdSku = document.createElement("td");
			tdSku.className = "ssx-cell-sku";
			const skuInp = document.createElement("input");
			skuInp.type = "text";
			skuInp.maxLength = 50;
			skuInp.spellcheck = false;
			skuInp.value = sku;
			skuInp.addEventListener("input", () => {
				variant.sku = skuInp.value.trim();
				chrome.storage.local.set({ currentProduct: product });
			});
			tdSku.appendChild(skuInp);
			const tdStock = document.createElement("td");
			tdStock.textContent = String(stock);
			const tdStatus = document.createElement("td");
			const badge = document.createElement("span");
			badge.className = "ssx-status-ready";
			badge.textContent = "Ready";
			tdStatus.appendChild(badge);
			const tdDel = document.createElement("td");
			const delBtn = document.createElement("button");
			delBtn.type = "button";
			delBtn.className = "ssx-var-del";
			delBtn.title = "Delete this variation";
			delBtn.setAttribute("aria-label", "Delete variation");
			delBtn.textContent = "✕";
			delBtn.addEventListener("click", () => {
				const idx = product.variants.indexOf(variant);
				if (idx === -1) return;
				product.variants.splice(idx, 1);
				product.hasVariants = product.variants.length > 1;
				chrome.storage.local.set({ currentProduct: product }, () => {
					_ssxRenderVariantRows(product.variants, product);
					_ssxText("ssx-var-count", `(${product.variants.length})`);
					if (window.UIHelper?.showToast) window.UIHelper.showToast("Variation removed", "success");
				});
			});
			tdDel.appendChild(delBtn);
			row.append(tdImg, tdDet, tdSup, tdEbay, tdProfit, tdSku, tdStock, tdStatus, tdDel);
			tbody.appendChild(row);
		});
	}
	/** Fills the editor from the product and connects its buttons. Safe to call again for a new product. */
	async function _ssxRenderExtended(product) {
		if (!product) return;
		const variants = Array.isArray(product.variants) ? product.variants : [];
		let variantsUpdated = false;
		const skuParentId = product.sourceId || product.parentAsin || product.asin || product.productId || "";
		const skuPrefix = window.SSSkuEngine?.prefixFor ? window.SSSkuEngine.prefixFor(product.supplier) : "AMZ";
		variants.forEach((variant) => {
			if (!variant.sku && variant.attrs) {
				variant.sku = window.SSSkuEngine ? window.SSSkuEngine.buildReadable(skuParentId, variant.attrs, skuPrefix) : skuParentId + (Object.values(variant.attrs || {}).map((option) => option?.productName || "").join("-") || "");
				variantsUpdated = true;
			}
		});
		if (!product.ebaySku && variants.length <= 1 && skuParentId && window.SSSkuEngine) {
			product.ebaySku = window.SSSkuEngine.buildReadable(skuParentId, {}, skuPrefix);
			variantsUpdated = true;
		}
		if (window.SSPricingApply) {
			const hashBefore = JSON.stringify({
				finalPrice: product.finalPrice,
				ebayPrice: product.ebayPrice,
				variants: variants.map((variant) => ({
					finalPrice: variant.finalPrice,
					ebayPrice: variant.ebayPrice
				}))
			});
			await window.SSPricingApply.applyToProduct(product, product.supplierKey || product.supplier || null);
			if (hashBefore !== JSON.stringify({
				finalPrice: product.finalPrice,
				ebayPrice: product.ebayPrice,
				variants: variants.map((variant) => ({
					finalPrice: variant.finalPrice,
					ebayPrice: variant.ebayPrice
				}))
			})) variantsUpdated = true;
		}
		if (variantsUpdated) chrome.storage.local.set({ currentProduct: product });
		const mainImg = (Array.isArray(product.images) ? product.images : [])[0] || variants[0] && variants[0].img || product.mainImage || "";
		const productId = product.sourceId || product.asin || product.parentAsin || product.productId || "";
		const isSingle = product.isSingleMode || product.mode === "single" || variants.length <= 1;
		const supplierMeta = _ssxSupplierMeta(product.supplier);
		_ssxImg("ssx-head-img", mainImg);
		_ssxText("ssx-head-title", product.title || "Product");
		const supplierChip = document.getElementById("ssx-head-supplier");
		if (supplierChip) {
			const logo = supplierChip.querySelector("img, svg");
			supplierChip.textContent = "";
			if (logo) supplierChip.appendChild(logo);
			supplierChip.appendChild(document.createTextNode(supplierMeta.displayName));
		}
		_ssxText("ssx-head-asin", `${supplierMeta.idLabel}: ${productId || "—"}`);
		_ssxImg("ssx-sum-img", mainImg);
		_ssxText("ssx-sum-asin", productId || "—");
		_ssxText("ssx-sum-condition", product.condition || "New");
		_ssxText("ssx-sum-varcount", String(variants.length));
		const supplierPrices = variants.map((variant) => _ssxCleanFloat(variant.raw_supplier_price ?? variant.price)).filter((price) => !isNaN(price));
		const ebayPrices = variants.map((variant) => _ssxCleanFloat(variant.finalPrice)).filter((price) => !isNaN(price));
		const stocks = variants.map((variant) => parseInt(variant.quantity, 10)).filter((stock) => !isNaN(stock));
		const baseSupplier = _ssxCleanFloat(product.raw_supplier_price ?? product.price) || supplierPrices[0] || 0;
		const baseEbay = _ssxCleanFloat(product.finalPrice) || ebayPrices[0] || 0;
		const avg = (arr) => arr.length ? arr.reduce((sum, value) => sum + value, 0) / arr.length : 0;
		const avgSupplier = supplierPrices.length ? avg(supplierPrices) : baseSupplier;
		const avgEbay = ebayPrices.length ? avg(ebayPrices) : baseEbay;
		const avgProfit = avgEbay - avgSupplier;
		const avgProfitPct = avgSupplier > 0 ? avgProfit / avgSupplier * 100 : 0;
		const totalStock = stocks.length ? stocks.reduce((sum, stock) => sum + stock, 0) : parseInt(product.quantity, 10) || 0;
		_ssxText("ssx-stat-supplier", _ssxMoney(avgSupplier));
		_ssxText("ssx-stat-ebay", _ssxMoney(avgEbay));
		_ssxText("ssx-stat-profit", `${_ssxMoney(avgProfit)} (${avgProfitPct.toFixed(1)}%)`);
		_ssxText("ssx-stat-stock", String(totalStock));
		_ssxText("ssx-stat-varcount", String(variants.length));
		const moveNode = (nodeId, mountId) => {
			const node = document.getElementById(nodeId);
			const mount = document.getElementById(mountId);
			if (node && mount && node.parentElement !== mount) mount.appendChild(node);
		};
		moveNode("ai-title-container", "ssx-title-mount");
		moveNode("description-preview", "ssx-desc-mount");
		moveNode("snipe-image-gallery", "ssx-gallery-mount");
		const singleBlock = document.getElementById("ssx-single-block");
		const varBlock = document.getElementById("ssx-var-block");
		function applyModeView(mode) {
			const single = mode === "single";
			if (singleBlock) singleBlock.style.display = single ? "block" : "none";
			if (varBlock) varBlock.style.display = single ? "none" : "block";
			document.querySelectorAll("#ssx-mode-seg .ssx-mode-btn").forEach((modeBtn) => modeBtn.classList.toggle("active", modeBtn.dataset.mode === mode));
		}
		if (isSingle) {
			const firstVariant = variants[0] || {};
			const singleCost = _ssxCleanFloat(firstVariant.raw_supplier_price ?? firstVariant.price ?? baseSupplier) || 0;
			_ssxText("ssx-single-supplier", _ssxMoney(singleCost));
			const ebayEl = document.getElementById("ssx-single-ebay");
			const singleEbay = _ssxCleanFloat(firstVariant.finalPrice ?? baseEbay) || 0;
			if (ebayEl && ebayEl.tagName === "INPUT") {
				ebayEl.value = singleEbay ? singleEbay.toFixed(2) : "";
				let hint = document.getElementById("ssx-single-price-hint");
				if (!hint && ebayEl.parentElement) {
					hint = document.createElement("div");
					hint.id = "ssx-single-price-hint";
					hint.className = "ssx-field-hint";
					ebayEl.parentElement.appendChild(hint);
				}
				if (hint) {
					hint.textContent = singleEbay ? "" : _ssxPricingMessage(product) || "No price calculated — type the eBay price";
					hint.style.display = singleEbay ? "none" : "block";
				}
				if (!ebayEl._ssxBound) {
					ebayEl._ssxBound = true;
					ebayEl.addEventListener("input", () => {
						const val = _ssxCleanFloat(ebayEl.value) || 0;
						const extPrice = document.getElementById("ext-price");
						if (extPrice) extPrice.value = ebayEl.value.trim();
						_ssxText("ssx-single-profit", val > 0 ? _ssxMoney(val - singleCost) : "—");
						const priceHint = document.getElementById("ssx-single-price-hint");
						if (priceHint && val > 0) priceHint.style.display = "none";
						if (val > 0) ebayEl.classList.remove("ssx-field-error");
						_saveExtEdits();
					});
				}
			} else if (ebayEl) ebayEl.textContent = _ssxMoney(singleEbay);
			const sProfit = singleEbay - singleCost;
			_ssxText("ssx-single-profit", singleEbay > 0 ? _ssxMoney(sProfit) : "—");
			const skuEl = document.getElementById("ssx-single-sku");
			if (skuEl) {
				const skuVal = product.ebaySku || firstVariant.sku || "";
				if ("value" in skuEl && skuEl.tagName === "INPUT") {
					skuEl.value = skuVal;
					const extSkuFld = document.getElementById("ext-sku");
					if (extSkuFld && !extSkuFld.value && skuVal) extSkuFld.value = skuVal;
					if (!skuEl._ssxBound) {
						skuEl._ssxBound = true;
						skuEl.addEventListener("input", () => {
							const extSku = document.getElementById("ext-sku");
							if (extSku) extSku.value = skuEl.value.trim();
							_saveExtEdits();
						});
					}
				} else skuEl.textContent = skuVal || "—";
			}
			_ssxText("ssx-single-stock", `${firstVariant.quantity || product.quantity || 1} · Ready`);
		} else _ssxRenderVariantRows(variants, product);
		_ssxText("ssx-var-count", `(${variants.length})`);
		applyModeView(isSingle ? "single" : "all");
		document.querySelectorAll("#ssx-mode-seg .ssx-mode-btn").forEach((btn) => {
			if (btn._ssxBound) return;
			btn._ssxBound = true;
			btn.addEventListener("click", () => applyModeView(btn.dataset.mode));
		});
		const initAiTriggers = () => {
			const titleBtn = document.getElementById("ssx-ai-title-btn");
			const genTitleBtn = document.getElementById("generate-ai-titles-btn");
			if (titleBtn && genTitleBtn && !titleBtn._ssxAiBound) {
				titleBtn._ssxAiBound = true;
				titleBtn.addEventListener("click", () => {
					const actionWrap = document.getElementById("ssx-title-action-wrap");
					if (actionWrap) actionWrap.innerHTML = `
                        <div class="ssx-ai-loading-status" id="ssx-title-loading-status" style="display: flex; align-items: center; gap: 6px;">
                            <span class="ssx-ai-fast-spin" aria-hidden="true"></span>
                            <span style="font-size: 11px; font-weight: 600; color: var(--x-primary); text-transform: uppercase; letter-spacing: 0.04em;">AI Writing...</span>
                        </div>
                    `;
					const titleDisplay = document.getElementById("ai-generated-title");
					if (titleDisplay) {
						titleDisplay.innerHTML = "";
						titleDisplay.classList.add("typing-active");
						titleDisplay.textContent = "Generating titles...";
					}
					genTitleBtn.click();
				});
			}
			const descBtn = document.getElementById("ssx-ai-desc-btn");
			const genDescBtn = document.getElementById("generate-description-btn");
			if (descBtn && genDescBtn && !descBtn._ssxAiBound) {
				descBtn._ssxAiBound = true;
				descBtn.addEventListener("click", () => {
					const actionWrap = document.getElementById("ssx-desc-action-wrap");
					if (actionWrap) actionWrap.innerHTML = `
                        <div class="ssx-ai-loading-status" id="ssx-desc-loading-status" style="display: flex; align-items: center; gap: 6px;">
                            <span class="ssx-ai-fast-spin" aria-hidden="true"></span>
                            <span style="font-size: 11px; font-weight: 600; color: var(--x-primary); text-transform: uppercase; letter-spacing: 0.04em;">AI Writing...</span>
                        </div>
                    `;
					const descPreview = document.getElementById("description-preview");
					if (descPreview) descPreview.innerHTML = `
                        <div class="description-placeholder typing-active">
                            <span>AI is researching product data...</span>
                        </div>
                    `;
					genDescBtn.click();
				});
			}
		};
		initAiTriggers();
		if (window.UIHelper) {
			const originalRenderInlineTitles = window.UIHelper.renderInlineTitles;
			window.UIHelper.renderInlineTitles = function(titles) {
				let normalizedTitles = [];
				if (Array.isArray(titles)) normalizedTitles = titles;
				else if (titles && Array.isArray(titles.titles)) normalizedTitles = titles.titles;
				else if (titles && titles.data && Array.isArray(titles.data.titles)) normalizedTitles = titles.data.titles;
				if (!normalizedTitles || normalizedTitles.length === 0) {
					if (originalRenderInlineTitles) originalRenderInlineTitles(titles);
					return;
				}
				const bestTitleStr = typeof normalizedTitles[0] === "object" ? normalizedTitles[0].title : normalizedTitles[0];
				chrome.storage.local.set({
					selectedEbayTitle: bestTitleStr,
					savedTitles: normalizedTitles,
					generatedAt: Date.now()
				});
				if (originalRenderInlineTitles) originalRenderInlineTitles(titles);
				const titleDisplay = document.getElementById("ai-generated-title");
				if (titleDisplay) {
					titleDisplay.innerHTML = "";
					titleDisplay.classList.add("typing-active");
					let i = 0;
					const timer = setInterval(() => {
						if (i < bestTitleStr.length) {
							i++;
							titleDisplay.textContent = bestTitleStr.slice(0, i);
						} else {
							clearInterval(timer);
							titleDisplay.classList.remove("typing-active");
							titleDisplay.classList.add("has-title");
							const actionWrap = document.getElementById("ssx-title-action-wrap");
							if (actionWrap) {
								actionWrap.innerHTML = `
                                <button class="ssx-btn ssx-btn-ai" id="ssx-ai-title-btn" type="button">Regenerate</button>
                            `;
								setTimeout(() => initAiTriggers(), 50);
							}
							titleDisplay.style.transition = "transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease";
							titleDisplay.style.transform = "scale(0.98)";
							titleDisplay.style.opacity = "0.9";
							requestAnimationFrame(() => {
								titleDisplay.style.transform = "scale(1)";
								titleDisplay.style.opacity = "1";
							});
						}
					}, 25);
				}
			};
			window.UIHelper.streamDescription = function(fullHtml) {
				const descPreview = document.getElementById("description-preview");
				const copyBtn = document.getElementById("copy-description-btn");
				if (!descPreview) return;
				descPreview.classList.remove("typing-active");
				descPreview.innerHTML = typeof _ssxSanitizeHtml === "function" ? _ssxSanitizeHtml(fullHtml) : fullHtml;
				const actionWrap = document.getElementById("ssx-desc-action-wrap");
				if (actionWrap) {
					actionWrap.innerHTML = `
                    <button class="ssx-btn ssx-btn-ai" id="ssx-ai-desc-btn" type="button">Regenerate description</button>
                `;
					setTimeout(() => initAiTriggers(), 50);
				}
				Array.from(descPreview.children).forEach((child) => {
					child.classList.add("paragraph-flash");
					setTimeout(() => {
						child.classList.remove("paragraph-flash");
					}, 1500);
				});
				if (copyBtn) copyBtn.disabled = false;
			};
		}
		const autoEditCb = document.getElementById("ssx-autoedit-toggle");
		if (autoEditCb && !autoEditCb._ssxBound) {
			autoEditCb._ssxBound = true;
			chrome.storage.local.get("autoEditEnabled", (stored) => {
				autoEditCb.checked = !!stored.autoEditEnabled;
			});
			autoEditCb.addEventListener("change", () => {
				chrome.storage.local.set({ autoEditEnabled: autoEditCb.checked });
			});
			chrome.storage.onChanged.addListener((changes, area) => {
				if (area === "local" && changes.autoEditEnabled) autoEditCb.checked = !!changes.autoEditEnabled.newValue;
			});
		}
		["ssx-upload-top", "ssx-upload-bot"].forEach((id) => {
			const uploadBtn = document.getElementById(id);
			if (uploadBtn && !uploadBtn._ssxBound) {
				uploadBtn._ssxBound = true;
				uploadBtn.addEventListener("click", _handleSidebarUpload);
			}
		});
		["ssx-save-draft-top", "ssx-save-draft-bot"].forEach((id) => {
			const draftBtn = document.getElementById(id);
			if (draftBtn && !draftBtn._ssxBound) {
				draftBtn._ssxBound = true;
				draftBtn.addEventListener("click", () => {
					_saveExtEdits();
					if (window.UIHelper?.showToast) window.UIHelper.showToast("Draft saved", "success");
				});
			}
		});
		["ssx-preview-top", "ssx-preview-bot"].forEach((id) => {
			const previewBtn = document.getElementById(id);
			if (previewBtn && !previewBtn._ssxBound) {
				previewBtn._ssxBound = true;
				previewBtn.addEventListener("click", () => {
					const panelPreviewBtn = document.getElementById("scrape-preview-btn");
					if (panelPreviewBtn) panelPreviewBtn.click();
				});
			}
		});
		const cancelBtn = document.getElementById("ssx-cancel-btn");
		if (cancelBtn && !cancelBtn._ssxBound) {
			cancelBtn._ssxBound = true;
			cancelBtn.addEventListener("click", () => {
				const closeBtn = document.getElementById("panel-close-btn");
				if (closeBtn) closeBtn.click();
			});
		}
		const backBtn = document.getElementById("ssx-back-btn");
		if (backBtn && !backBtn._ssxBound) {
			backBtn._ssxBound = true;
			backBtn.addEventListener("click", () => {
				const closeBtn = document.getElementById("panel-close-btn");
				if (closeBtn) closeBtn.click();
			});
		}
		const copyIdBtn = document.getElementById("ssx-copy-asin");
		if (copyIdBtn && !copyIdBtn._ssxBound) {
			copyIdBtn._ssxBound = true;
			copyIdBtn.addEventListener("click", () => {
				if (productId) navigator.clipboard?.writeText(productId);
			});
		}
	}
	function _ssxUpdateTitleMeter() {
		const titleEl = document.getElementById("ai-generated-title");
		const counter = document.getElementById("ai-title-counter");
		if (!titleEl || !counter || !window.SSTitleQuality) return;
		const text = ("value" in titleEl && titleEl.tagName !== "DIV" ? titleEl.value : titleEl.innerText || titleEl.textContent || "").replace(/\s+/g, " ").trim();
		const result = window.SSTitleQuality.check(text);
		counter.textContent = `${result.counter} characters`;
		counter.classList.remove("ssx-count-ok", "ssx-count-warn", "ssx-count-over");
		counter.classList.add(result.level === "over" ? "ssx-count-over" : result.level === "warn" ? "ssx-count-warn" : "ssx-count-ok");
		counter.style.color = "";
		let tips = document.getElementById("ssx-title-tips");
		if (!tips) {
			tips = document.createElement("ul");
			tips.id = "ssx-title-tips";
			tips.className = "ssx-title-tips";
			tips.setAttribute("aria-live", "polite");
			const mount = document.getElementById("ssx-title-mount") || titleEl.parentElement;
			if (mount) mount.appendChild(tips);
		}
		tips.textContent = "";
		result.tips.forEach((tip) => {
			const item = document.createElement("li");
			if (tip.level === "block") item.className = "is-block";
			item.textContent = tip.message;
			tips.appendChild(item);
		});
	}
	function _ssxBindTitleMeter() {
		const titleEl = document.getElementById("ai-generated-title");
		if (!titleEl || titleEl._ssxMeterBound) {
			_ssxUpdateTitleMeter();
			return;
		}
		titleEl._ssxMeterBound = true;
		titleEl.addEventListener("input", _ssxUpdateTitleMeter);
		try {
			new MutationObserver(_ssxUpdateTitleMeter).observe(titleEl, {
				childList: true,
				characterData: true,
				subtree: true
			});
		} catch (_) {}
		_ssxUpdateTitleMeter();
	}
	async function showSidebarExtended$1(opts = {}) {
		const stored = await chrome.storage.local.get(["currentProduct", "panelSource"]);
		if (!stored.currentProduct) return;
		if (opts.force !== true && stored.panelSource !== "sidebar") return;
		const product = stored.currentProduct;
		const wrap = document.getElementById("ss-extended-editor");
		if (!wrap) {
			console.warn("[showSidebarExtended] #ss-extended-editor not in DOM");
			return;
		}
		wrap.style.display = "block";
		const shell = document.querySelector(".ss-panel-shell");
		if (shell) shell.classList.add("ssx-active");
		["ss-header", "snipe-main-container"].forEach((id) => {
			const el = document.getElementById(id);
			if (el) el.style.display = "none";
		});
		[".ss-image-overview", ".ss-action-bar.bottom-action-toolbar"].forEach((sel) => {
			const el = document.querySelector(sel);
			if (el) el.style.display = "none";
		});
		const setField = (id, val) => {
			const el = document.getElementById(id);
			if (el && val != null) el.value = val;
		};
		setField("ext-title", product.title);
		setField("ext-price", product.finalPrice);
		setField("ext-sku", product.ebaySku);
		setField("ext-qty", product.quantity || 1);
		const mainTitle = document.getElementById("ai-generated-title");
		if (mainTitle && product.title) mainTitle.textContent = product.title;
		_ssxBindTitleMeter();
		const descDisplay = document.getElementById("description-preview");
		if (descDisplay) chrome.storage.local.get([
			"selectedEbayDescription",
			"generatedDescription",
			"selectedDescriptionTimestamp"
		], async (result) => {
			let draft = null;
			if (window.SSListingDraft) try {
				draft = await window.SSListingDraft.getDraft();
			} catch (e) {
				console.warn("[showSidebarExtended] Failed to get draft:", e);
			}
			const scannedAt = product.lastScannedAt || product.scrapedAt || 0;
			const description = (!scannedAt || (result.selectedDescriptionTimestamp || 0) >= scannedAt ? result.selectedEbayDescription || result.generatedDescription || "" : "") || draft && draft.description || product.description || "";
			if (description) {
				descDisplay.innerHTML = _ssxSanitizeHtml(description);
				descDisplay.classList.remove("description-empty-state");
				const copyBtn = document.getElementById("copy-description-btn");
				if (copyBtn) {
					copyBtn.disabled = false;
					copyBtn.style.display = "inline-flex";
				}
				const descCounter = document.querySelector(".ss-desc-counter");
				if (descCounter) descCounter.innerHTML = `${(descDisplay.innerText || "").length} / 5000 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="width: 12px; height: 12px; color: #22c55e;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
			} else {
				if (!descDisplay.querySelector(".description-placeholder")) descDisplay.innerHTML = `
                        <div class="ss-desc-empty description-placeholder description-empty-state" contenteditable="false">
                          <svg class="ss-empty-icon" viewBox="0 0 24 24" fill="none" stroke="var(--ss-green)" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                          <h4 class="ss-empty-title">No description yet</h4>
                          <p class="ss-empty-subtitle">Select “Write description” to generate one.</p>
                        </div>
                    `;
				const descCounter = document.querySelector(".ss-desc-counter");
				if (descCounter) descCounter.innerHTML = `0 / 5000 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="width: 12px; height: 12px; color: #22c55e;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
				const copyBtn = document.getElementById("copy-description-btn");
				if (copyBtn) {
					copyBtn.disabled = true;
					copyBtn.style.display = "none";
				}
			}
		});
		const variations = product.variations || [];
		const varWrap = document.getElementById("ext-variations-wrap");
		const varContainer = document.getElementById("ext-variations");
		if (variations.length > 0 && varWrap && varContainer) {
			varWrap.style.display = "block";
			varContainer.innerHTML = "";
			variations.forEach((dim) => {
				const dimEl = document.createElement("div");
				dimEl.style.cssText = "margin-bottom:8px;";
				const hdr = document.createElement("div");
				hdr.style.cssText = "font-size:11px;color:var(--ss-muted,#94a3b8);margin-bottom:4px;font-weight:600;";
				hdr.textContent = dim.label || "";
				dimEl.appendChild(hdr);
				const chips = document.createElement("div");
				chips.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;";
				(dim.values || []).forEach((val) => {
					const chip = document.createElement("span");
					chip.textContent = val;
					const isSelected = product.selectedVariation && Object.values(product.selectedVariation).some((selected) => String(selected).toLowerCase() === String(val).toLowerCase());
					chip.style.cssText = `padding:2px 10px;border-radius:12px;font-size:11px;border:1px solid ${isSelected ? "var(--ss-green,#22c55e)" : "var(--ss-border,#334155)"};background:var(--ss-bg,#0f172a);color:${isSelected ? "var(--ss-green,#22c55e)" : "var(--ss-muted,#94a3b8)"};`;
					chips.appendChild(chip);
				});
				dimEl.appendChild(chips);
				varContainer.appendChild(dimEl);
			});
		}
		const specs = product.specs || product.specifications || {};
		const specKeys = Object.keys(specs);
		const specWrap = document.getElementById("ext-specs-wrap");
		const specContainer = document.getElementById("ext-specs");
		if (specKeys.length > 0 && specWrap && specContainer) {
			specWrap.style.display = "block";
			specContainer.innerHTML = "";
			const details = document.createElement("details");
			details.style.cssText = "border:1px solid var(--ss-border,#334155);border-radius:6px;overflow:hidden;";
			const summary = document.createElement("summary");
			summary.style.cssText = "padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;color:var(--ss-muted,#94a3b8);list-style:none;display:flex;align-items:center;gap:6px;user-select:none;";
			summary.innerHTML = `<span style="font-size:10px;transition:transform 0.2s;" class="ext-specs-arrow">▶</span> Item Specifics <span style="font-size:10px;opacity:0.6;">(${specKeys.length})</span>`;
			details.addEventListener("toggle", () => {
				const arrow = details.querySelector(".ext-specs-arrow");
				if (arrow) arrow.style.transform = details.open ? "rotate(90deg)" : "rotate(0deg)";
			});
			const body = document.createElement("div");
			body.style.cssText = "padding:8px 10px;display:flex;flex-direction:column;gap:4px;";
			specKeys.forEach((key) => {
				const row = document.createElement("div");
				row.style.cssText = "display:flex;gap:8px;align-items:center;";
				const lbl = document.createElement("span");
				lbl.textContent = key;
				lbl.style.cssText = "flex:0 0 130px;font-size:11px;color:var(--ss-muted,#94a3b8);";
				const inp = document.createElement("input");
				inp.type = "text";
				inp.value = specs[key] || "";
				inp.dataset.specKey = key;
				inp.style.cssText = "flex:1;padding:4px 6px;border-radius:4px;border:1px solid var(--ss-border,#334155);background:var(--ss-bg,#0f172a);color:inherit;font-size:12px;";
				inp.addEventListener("input", _saveExtEdits);
				row.appendChild(lbl);
				row.appendChild(inp);
				body.appendChild(row);
			});
			details.appendChild(summary);
			details.appendChild(body);
			specContainer.appendChild(details);
		}
		[
			"ext-title",
			"ext-price",
			"ext-sku",
			"ext-qty"
		].forEach((id) => {
			const el = document.getElementById(id);
			if (el) el.addEventListener("input", _saveExtEdits);
		});
		const extTitle = document.getElementById("ext-title");
		if (extTitle && mainTitle) extTitle.addEventListener("input", () => {
			mainTitle.textContent = extTitle.value;
		});
		const origBtn = document.getElementById("opti-list-btn");
		if (origBtn) {
			const newBtn = origBtn.cloneNode(true);
			newBtn.textContent = "Upload";
			origBtn.parentNode.replaceChild(newBtn, origBtn);
			newBtn.addEventListener("click", _handleSidebarUpload);
		}
		await _ssxRenderExtended(product);
	}
	window.showSidebarExtended = showSidebarExtended$1;
	window._ssxRenderExtended = _ssxRenderExtended;
	window._saveExtEdits = _saveExtEdits;
	window._handleSidebarUpload = _handleSidebarUpload;
	window.ssxValidateUpload = ssxValidateUpload;
	window._ssxUpdateTitleMeter = _ssxUpdateTitleMeter;
	//#endregion
	//#region common/listing-draft.js
	/**
	* listing-draft.js — Shared listing draft state for SellerSuit
	*
	* Uses chrome.storage.session (MV3, shared across all extension contexts
	* within a browser session). Falls back to chrome.storage.local if session
	* is unavailable (older Chrome builds).
	*
	* Also mirrors to chrome.storage.local `currentProduct` for backward
	* compatibility with panel-store.js, panel.js, and ebay_prelist.js.
	*
	* Draft schema:
	*   supplier         string   — 'amazon' | 'walmart' | ...
	*   mode             string   — 'single' | 'all'
	*   asin             string
	*   parentAsin       string | null
	*   title            string
	*   description      string
	*   title_source     string   — 'scraped' | 'ai' | 'manual'
	*   description_source string — 'scraped' | 'ai' | 'manual'
	*   mainImage        string   — primary image URL
	*   images           string[] — all product images
	*   selectedVariant  object | null — for single mode
	*   variants         object[] — all variation rows
	*   variationCount   number
	*   pricing          { rawPrice, finalPrice, currency }
	*   sku              string
	*   price_source     string   — 'calculated' | 'manual'
	*   sku_source       string   — 'generated' | 'manual'
	*   userOverrides    object   — freeform map of manual field edits
	*   lastScannedAt    number   — Date.now() timestamp
	*/
	(function() {
		"use strict";
		const DRAFT_KEY = "listingDraft";
		function _store() {
			return chrome.storage.local;
		}
		/**
		* Save a full draft object. Also mirrors to currentProduct in local storage
		* for backward compatibility.
		* @param {object} draft
		* @returns {Promise<void>}
		*/
		function saveDraft(draft) {
			return new Promise((resolve, reject) => {
				const ts = draft.lastScannedAt || Date.now();
				const d = {
					...draft,
					lastScannedAt: ts
				};
				const legacyProduct = _draftToLegacyProduct(d);
				_store().set({ [DRAFT_KEY]: d }, () => {
					if (chrome.runtime.lastError) {
						reject(chrome.runtime.lastError);
						return;
					}
					chrome.storage.local.set({ currentProduct: legacyProduct }, () => {
						if (chrome.runtime.lastError) console.warn("[SS Draft] local mirror failed:", chrome.runtime.lastError);
						resolve();
					});
				});
			});
		}
		/**
		* Read the current draft.
		* @returns {Promise<object|null>}
		*/
		function getDraft() {
			return new Promise((resolve) => {
				_store().get(DRAFT_KEY, (result) => {
					if (chrome.runtime.lastError) {
						console.warn("[SS Draft] getDraft error:", chrome.runtime.lastError);
						resolve(null);
						return;
					}
					resolve(result[DRAFT_KEY] || null);
				});
			});
		}
		/**
		* Merge a partial update into the existing draft. Creates draft if missing.
		* @param {object} patch
		* @returns {Promise<object>} merged draft
		*/
		async function patchDraft(patch) {
			const existing = await getDraft() || {};
			const current = await _getCurrentProduct();
			const fold = _sameItem(existing, current) ? _pricingPatchFrom(current, existing) : {};
			const merged = {
				...existing,
				...fold,
				...patch,
				lastScannedAt: Date.now()
			};
			await saveDraft(merged);
			return merged;
		}
		/**
		* Write a freshly (re)priced product back into the draft — top-level price,
		* pricing metadata AND variants together. Use after every re-price.
		* @param {object} product  re-priced product (currentProduct shape)
		* @returns {Promise<object>} merged draft
		*/
		async function syncPricingFromProduct(product) {
			if (!product) return getDraft();
			return patchDraft(_pricingPatchFrom(product, await getDraft() || {}));
		}
		/** Draft fields that carry a product's price state (currentProduct → draft). */
		function _pricingPatchFrom(product, existing) {
			const rawPrice = _num(product.raw_supplier_price) ?? _num(product.price);
			const variants = Array.isArray(product.variants) ? product.variants : existing.variants || [];
			return {
				variants,
				variationCount: variants.length,
				pricing: {
					...existing.pricing || {},
					...rawPrice != null ? { rawPrice } : {},
					finalPrice: _num(product.finalPrice),
					ebayPrice: _num(product.ebayPrice),
					currency: product.currency || existing.pricing && existing.pricing.currency || "USD"
				},
				price_source: product.price_source || existing.price_source || "calculated",
				pricingRuleVersion: product.pricingRuleVersion ?? null,
				pricingIssue: product.pricingIssue || null,
				supplierKey: product.supplierKey || existing.supplierKey || null,
				shippingCost: product.shippingCost ?? existing.shippingCost ?? null
			};
		}
		function _getCurrentProduct() {
			return new Promise((resolve) => {
				try {
					chrome.storage.local.get("currentProduct", (r) => {
						chrome.runtime.lastError;
						resolve(r && r.currentProduct || null);
					});
				} catch (_) {
					resolve(null);
				}
			});
		}
		/** True only when draft and product describe the same supplier item. */
		function _sameItem(draft, product) {
			if (!draft || !product) return false;
			const idOf = (o) => o.sourceId || o.parentAsin || o.asin || null;
			const a = idOf(draft);
			const b = idOf(product);
			return !!a && a === b;
		}
		function _num(v) {
			if (v === null || v === void 0 || v === "") return null;
			const n = parseFloat(v);
			return Number.isFinite(n) ? n : null;
		}
		/**
		* Clear the current draft (and remove legacy currentProduct mirror).
		* @returns {Promise<void>}
		*/
		function clearDraft() {
			return new Promise((resolve) => {
				_store().remove(DRAFT_KEY, () => {
					chrome.storage.local.remove("currentProduct", () => resolve());
				});
			});
		}
		/**
		* Build a legacy `currentProduct` object from a draft so that code
		* that reads `currentProduct` from chrome.storage.local still works.
		* @param {object} d draft
		* @returns {object}
		*/
		function _draftToLegacyProduct(d) {
			return {
				asin: d.asin || null,
				parentAsin: d.parentAsin || null,
				sourceId: d.sourceId || d.parentAsin || d.asin || null,
				marketplace: d.supplier || "amazon",
				isSingleMode: d.mode === "single",
				title: d.title || "",
				description: d.description || "",
				images: d.images || [],
				mainImage: d.mainImage || d.images && d.images[0] || null,
				price: d.pricing && d.pricing.rawPrice != null ? d.pricing.rawPrice : null,
				finalPrice: d.pricing && d.pricing.finalPrice != null ? d.pricing.finalPrice : null,
				raw_supplier_price: d.pricing && d.pricing.rawPrice != null ? d.pricing.rawPrice : null,
				currency: d.pricing && d.pricing.currency || "USD",
				ebayPrice: d.pricing && d.pricing.ebayPrice != null ? d.pricing.ebayPrice : null,
				pricingRuleVersion: d.pricingRuleVersion ?? null,
				supplierKey: d.supplierKey || null,
				shippingCost: d.shippingCost ?? null,
				...d.pricingIssue ? { pricingIssue: d.pricingIssue } : {},
				ebaySku: d.sku || null,
				variants: d.variants || [],
				hasVariants: Array.isArray(d.variants) && d.variants.length > 1,
				variationCount: d.variationCount || (Array.isArray(d.variants) ? d.variants.length : 0),
				selectedVariant: d.selectedVariant || null,
				title_source: d.title_source || "scraped",
				description_source: d.description_source || "scraped",
				price_source: d.price_source || "calculated",
				sku_source: d.sku_source || "generated",
				specs: d.specs || {},
				lastScannedAt: d.lastScannedAt || Date.now()
			};
		}
		/**
		* Build a draft from a scraped product object (normalized input from
		* amazon-variant-scraper.js / panel-main.js SCRAPE_SINGLE / SCRAPE_VARIANTS).
		* @param {object} product  scraped product
		* @param {string} [mode]   'single' | 'all'
		* @returns {object} draft
		*/
		function productToDraft(product, mode) {
			const m = mode || (product.isSingleMode ? "single" : "all");
			const rawPrice = parseFloat(product.price) || 0;
			const finalPrice = product.finalPrice != null ? parseFloat(product.finalPrice) : null;
			return {
				supplier: product.marketplace || product.supplier || "amazon",
				mode: m,
				asin: product.asin || null,
				parentAsin: product.parentAsin || null,
				sourceId: product.sourceId || product.parentAsin || product.asin || null,
				title: product.title || "",
				description: product.description || "",
				title_source: "scraped",
				description_source: "scraped",
				mainImage: product.images && product.images[0] || null,
				images: product.images || [],
				selectedVariant: m === "single" ? product.variants && product.variants[0] || null : null,
				variants: product.variants || [],
				variationCount: Array.isArray(product.variants) ? product.variants.length : 0,
				pricing: {
					rawPrice,
					finalPrice,
					ebayPrice: _num(product.ebayPrice),
					currency: product.currency || "USD"
				},
				pricingRuleVersion: product.pricingRuleVersion ?? null,
				supplierKey: product.supplierKey || null,
				shippingCost: product.shippingCost ?? null,
				sku: product.ebaySku || null,
				specs: product.specs || product.specifications || {},
				price_source: "calculated",
				sku_source: "generated",
				userOverrides: {},
				lastScannedAt: product.scrapedAt || Date.now()
			};
		}
		window.SSListingDraft = {
			saveDraft,
			getDraft,
			syncPricingFromProduct,
			patchDraft,
			clearDraft,
			productToDraft
		};
	})();
	//#endregion
	//#region suppliers/core/pricing-core.js
	window.SSPricingCore = (() => {
		"use strict";
		const VALID_ROUNDING_RULES = new Set([
			"NONE",
			"END_99",
			"END_95",
			"END_49",
			"ROUND_UP"
		]);
		/**
		* Convert a decimal price value to integer cents.
		* Throws on NaN, negative, or non-finite input.
		* @param {number|string} value  e.g. 19.99 → 1999
		* @returns {number} integer cents
		*/
		function parseToIntCents(value) {
			const n = typeof value === "string" ? parseFloat(value) : Number(value);
			if (!isFinite(n)) throw new RangeError(`parseToIntCents: non-finite value "${value}"`);
			if (n < 0) throw new RangeError(`parseToIntCents: negative value "${value}"`);
			return Math.round(n * 100);
		}
		/**
		* Convert integer cents back to a 2-decimal display string.
		* Only call at output boundaries, never during computation.
		* @param {number} cents  integer
		* @returns {string}  e.g. 1999 → "19.99"
		*/
		function centsToDisplay(cents) {
			return (cents / 100).toFixed(2);
		}
		/**
		* Apply a rounding rule to an integer-cent value.
		* Guarantee: result is always >= cents (never reduces the price).
		*
		* END_99 / END_95 / END_49:
		*   Find the smallest value >= cents whose last-two digits equal the target.
		* ROUND_UP:
		*   Ceil to the next whole unit (already-whole stays).
		* NONE:
		*   Return unchanged.
		*
		* @param {number} cents  integer >= 0
		* @param {string} rule   one of VALID_ROUNDING_RULES
		* @returns {number} integer >= cents
		*/
		function applyRoundingRule(cents, rule) {
			if (!VALID_ROUNDING_RULES.has(rule)) throw new TypeError(`Unknown rounding rule: "${rule}"`);
			if (rule === "NONE") return cents;
			if (rule === "ROUND_UP") return cents % 100 === 0 ? cents : Math.ceil(cents / 100) * 100;
			const t = {
				END_99: 99,
				END_95: 95,
				END_49: 49
			}[rule];
			const candidate = Math.floor(cents / 100) * 100 + t;
			return candidate >= cents ? candidate : candidate + 100;
		}
		/**
		* Calculate the full eBay selling-price breakdown for one product.
		*
		* Two formula versions, selected by rule.formulaVersion (default 1):
		*
		* v1 — LEGACY additive (fees computed on COST). Preserved byte-for-byte for
		*      existing user rules; systematically under-collects sale-based fees.
		*   baseCost      = supplierPrice + shippingCost + shippingBuffer + fixedHandlingFee
		*   marketplaceFee= baseCost * marketplaceFeePercent / 100
		*   currencyBuffer= baseCost * currencyBufferPercent / 100
		*   targetProfit  = max(baseCost * profitMarginPercent / 100, minimumProfit)
		*   rawFinal      = baseCost + marketplaceFee + currencyBuffer + targetProfit
		*   finalPrice    = applyRoundingRule(rawFinal, roundingRule)
		*   realizedProfit= finalPrice - baseCost - marketplaceFee - currencyBuffer
		*
		* v2 — SALE-BASED gross-up (fees modeled the way eBay actually charges:
		*      % of the sale price plus a fixed per-order fee). Guarantees the
		*      configured profit is the profit actually realized after fees.
		*   totalCost   = supplierPrice + shippingCost + shippingBuffer + fixedHandlingFee
		*   pctOfSale   = marketplaceFeePercent + currencyBufferPercent   (of FINAL price)
		*   denominator = 1 - pctOfSale/100        (rejected when <= 0.25 — fees too high)
		*   price       = max( (totalCost*(1+profit%) + perOrderFee) / denominator,   ← profit as markup on cost
		*                      (totalCost + perOrderFee + minimumProfit) / denominator ) ← min REALIZED profit
		*   finalPrice  = applyRoundingRule(price)  — never reduces
		*   realizedProfit = finalPrice - round(finalPrice*mkt%) - round(finalPrice*fx%)
		*                    - perOrderFee - totalCost   (>= target by construction)
		*
		* Note: realizedProfit >= targetProfit in both versions because rounding
		* never goes down (v2 additionally bump-verifies across rounding steps).
		*
		* @param {object} rule              from user_pricing_settings row
		* @param {number|string} supplierPriceDec  decimal USD (e.g. 19.99)
		* @param {number|string} shippingCostDec   decimal USD (e.g. 4.99) — 0 if free shipping
		* @returns {object} full breakdown (all price fields as display strings)
		*/
		function calculatePrice(rule, supplierPriceDec, shippingCostDec) {
			if (Number((rule || {}).formulaVersion ?? 1) === 2) return calculatePriceV2(rule, supplierPriceDec, shippingCostDec);
			const sp = parseToIntCents(supplierPriceDec);
			const sc = parseToIntCents(shippingCostDec);
			const sb = parseToIntCents(rule.shippingBuffer ?? 0);
			const fh = parseToIntCents(rule.fixedHandlingFee ?? 0);
			const baseCost = sp + sc + sb + fh;
			if (baseCost <= 0) throw new RangeError("calculatePrice: baseCost must be positive");
			const mktFee = Math.round(baseCost * (rule.marketplaceFeePercent ?? 0) / 100);
			const fxBuf = Math.round(baseCost * (rule.currencyBufferPercent ?? 0) / 100);
			const tgtProfit = Math.max(Math.round(baseCost * (rule.profitMarginPercent ?? 0) / 100), parseToIntCents(rule.minimumProfit ?? 0));
			const rawFinal = baseCost + mktFee + fxBuf + tgtProfit;
			const finalCents = applyRoundingRule(rawFinal, rule.roundingRule ?? "NONE");
			const realizedProfit = finalCents - baseCost - mktFee - fxBuf;
			const marginPct = finalCents > 0 ? realizedProfit / finalCents * 100 : 0;
			return {
				finalPrice: centsToDisplay(finalCents),
				supplierPrice: centsToDisplay(sp),
				shippingCost: centsToDisplay(sc),
				shippingBuffer: centsToDisplay(sb),
				fixedHandlingFee: centsToDisplay(fh),
				baseCost: centsToDisplay(baseCost),
				marketplaceFee: centsToDisplay(mktFee),
				currencyBuffer: centsToDisplay(fxBuf),
				profit: centsToDisplay(realizedProfit),
				marginPercent: parseFloat(marginPct.toFixed(2)),
				roundingRule: rule.roundingRule ?? "NONE",
				formulaVersion: 1,
				supplierKey: rule.supplierKey ?? null,
				ruleVersion: rule.ruleVersion ?? null,
				breakdown: {
					spCents: sp,
					scCents: sc,
					sbCents: sb,
					fhCents: fh,
					baseCost,
					mktFee,
					fxBuf,
					tgtProfit,
					rawFinal,
					finalCents
				}
			};
		}
		/**
		* v2 — sale-based fee gross-up. See calculatePrice() docblock for the model.
		* Internal: callers go through calculatePrice(), which dispatches on
		* rule.formulaVersion. Exported for direct testing.
		*/
		function calculatePriceV2(rule, supplierPriceDec, shippingCostDec) {
			const sp = parseToIntCents(supplierPriceDec);
			const sc = parseToIntCents(shippingCostDec);
			const sb = parseToIntCents(rule.shippingBuffer ?? 0);
			const fh = parseToIntCents(rule.fixedHandlingFee ?? 0);
			const po = parseToIntCents(rule.perOrderFee ?? 0);
			const totalCost = sp + sc + sb + fh;
			if (totalCost <= 0) throw new RangeError("calculatePrice: baseCost must be positive");
			const mktPct = Number(rule.marketplaceFeePercent ?? 0);
			const fxPct = Number(rule.currencyBufferPercent ?? 0);
			const pctOfSale = mktPct + fxPct;
			const denominator = 1 - pctOfSale / 100;
			if (!(denominator > .25)) throw new RangeError(`calculatePrice: sale-based fees too high (${pctOfSale}% of sale leaves denominator ${denominator.toFixed(2)}); refusing to price`);
			const profitPct = Number(rule.profitMarginPercent ?? 0);
			const minProfit = parseToIntCents(rule.minimumProfit ?? 0);
			const tgtProfit = Math.max(Math.round(totalCost * profitPct / 100), minProfit);
			const candidateMarkup = Math.ceil((totalCost * (1 + profitPct / 100) + po) / denominator);
			const candidateMin = Math.ceil((totalCost + po + minProfit) / denominator);
			let rawFinal = Math.max(candidateMarkup, candidateMin);
			const realizedAt = (cents) => cents - Math.round(cents * mktPct / 100) - Math.round(cents * fxPct / 100) - po - totalCost;
			let finalCents = applyRoundingRule(rawFinal, rule.roundingRule ?? "NONE");
			let guard = 0;
			while (realizedAt(finalCents) < tgtProfit) {
				if (++guard > 300) throw new RangeError("calculatePrice: could not satisfy profit target (internal error)");
				rawFinal += 1;
				finalCents = applyRoundingRule(rawFinal, rule.roundingRule ?? "NONE");
			}
			const mktFee = Math.round(finalCents * mktPct / 100);
			const fxBuf = Math.round(finalCents * fxPct / 100);
			const realizedProfit = realizedAt(finalCents);
			const marginPct = finalCents > 0 ? realizedProfit / finalCents * 100 : 0;
			return {
				finalPrice: centsToDisplay(finalCents),
				supplierPrice: centsToDisplay(sp),
				shippingCost: centsToDisplay(sc),
				shippingBuffer: centsToDisplay(sb),
				fixedHandlingFee: centsToDisplay(fh),
				baseCost: centsToDisplay(totalCost),
				marketplaceFee: centsToDisplay(mktFee),
				currencyBuffer: centsToDisplay(fxBuf),
				perOrderFee: centsToDisplay(po),
				profit: centsToDisplay(realizedProfit),
				marginPercent: parseFloat(marginPct.toFixed(2)),
				roundingRule: rule.roundingRule ?? "NONE",
				formulaVersion: 2,
				supplierKey: rule.supplierKey ?? null,
				ruleVersion: rule.ruleVersion ?? null,
				breakdown: {
					spCents: sp,
					scCents: sc,
					sbCents: sb,
					fhCents: fh,
					poCents: po,
					baseCost: totalCost,
					mktFee,
					fxBuf,
					tgtProfit,
					rawFinal,
					finalCents
				}
			};
		}
		return {
			parseToIntCents,
			centsToDisplay,
			applyRoundingRule,
			calculatePrice,
			calculatePriceV2
		};
	})();
	(/* @__PURE__ */ __commonJSMin(((exports, module) => {
		(function(root) {
			"use strict";
			const CACHE_KEY = "pricingRulesCache";
			function _cleanFloat(val) {
				if (val === null || val === void 0) return 0;
				if (typeof val === "number") return Number.isFinite(val) ? val : 0;
				const parsed = parseFloat(String(val).replace(/[^\d.-]/g, ""));
				return Number.isFinite(parsed) ? parsed : 0;
			}
			/** Read the synced rules cache (chrome.storage.local). Null when unavailable. */
			async function getRulesCache() {
				try {
					return (await new Promise((resolve) => chrome.storage.local.get(CACHE_KEY, resolve)))[CACHE_KEY] || null;
				} catch (_) {
					return null;
				}
			}
			/** Find the cached rule entry for a supplier key. Null when not synced/known. */
			function ruleFromCache(rulesCache, supplierKey) {
				if (!rulesCache || !Array.isArray(rulesCache.suppliers) || !supplierKey) return null;
				return rulesCache.suppliers.find((s) => s.supplierKey === supplierKey) || null;
			}
			/**
			* Resolve which supplier's rule governs a product when the caller doesn't
			* already know. Preference: key stamped at scan time → supplier field →
			* registry URL match → ASIN implies Amazon. Null = cannot price (callers
			* get a clean 'no_supplier_key' outcome — never a guessed formula).
			*/
			function resolveSupplierKey(product) {
				if (!product) return null;
				if (product.supplierKey) return product.supplierKey;
				if (product.supplier) return product.supplier;
				const url = product.url || product.amazonUrl || "";
				if (url && root.SSSupplierRegistry && typeof root.SSSupplierRegistry.match === "function") try {
					const adapter = root.SSSupplierRegistry.match(url);
					if (adapter && adapter.supplierId) return adapter.supplierId;
				} catch (_) {}
				if (product.asin || product.parentAsin || product.ASIN) return "amazon";
				return null;
			}
			/**
			* Compute one selling price from a RAW supplier price. Returns a number or
			* null (never throws, never invents input).
			*/
			function priceFromRaw(rawPrice, ruleEntry, shippingCost) {
				const raw = _cleanFloat(rawPrice);
				const shipping = Math.max(0, _cleanFloat(shippingCost));
				if (!(raw > 0)) return null;
				if (!ruleEntry || !ruleEntry.calculationRule) return null;
				if (ruleEntry.isEnabled === false) return null;
				if (typeof root.SSPricingCore === "undefined") return null;
				try {
					const result = root.SSPricingCore.calculatePrice(ruleEntry.calculationRule, raw, shipping);
					return parseFloat(result.finalPrice);
				} catch (_) {
					return null;
				}
			}
			/**
			* Apply the supplier's dashboard pricing rule to a product IN PLACE.
			* Pure with respect to inputs other than `product` — unit-testable by
			* passing a fixed rulesCache.
			*
			* @param {object} product     normalized scraped product (mutated)
			* @param {object} rulesCache  pricingRulesCache shape ({ suppliers: [...] })
			* @param {string} supplierKey 'amazon' | 'walmart' | 'aliexpress' | ...
			* @returns {{ priced: boolean, reason: string|null, ruleVersion: number|null }}
			*/
			function applyWithRules(product, rulesCache, supplierKey) {
				if (!product) return {
					priced: false,
					reason: "no_product",
					ruleVersion: null
				};
				const key = supplierKey || resolveSupplierKey(product);
				if (key) {
					product.supplierKey = key;
					if (!product.supplier) product.supplier = key;
				} else return {
					priced: false,
					reason: "no_supplier_key",
					ruleVersion: null
				};
				const ruleEntry = ruleFromCache(rulesCache, key);
				if (!ruleEntry) return {
					priced: false,
					reason: "no_rule_synced",
					ruleVersion: null
				};
				if (ruleEntry.isEnabled === false) return {
					priced: false,
					reason: "rule_disabled",
					ruleVersion: ruleEntry.ruleVersion ?? null
				};
				if (typeof root.SSPricingCore === "undefined") return {
					priced: false,
					reason: "pricing_core_unavailable",
					ruleVersion: null
				};
				const currency = String(product.currency || "USD").toUpperCase();
				if (/^[A-Z]{3}$/.test(currency) && currency !== "USD") return {
					priced: false,
					reason: "unsupported_currency",
					ruleVersion: ruleEntry.ruleVersion ?? null
				};
				const shipping = Math.max(0, _cleanFloat(product.shippingCost));
				const baseRaw = _cleanFloat(product.raw_supplier_price) || _cleanFloat(product.price);
				if (baseRaw > 0) product.raw_supplier_price = baseRaw;
				let pricedAnything = false;
				const topIsManual = product.price_source === "manual" && _cleanFloat(product.finalPrice) > 0;
				if (baseRaw > 0 && !topIsManual) {
					const finalPrice = priceFromRaw(baseRaw, ruleEntry, shipping);
					if (finalPrice !== null) {
						product.finalPrice = finalPrice;
						if (product.price_source === "calculated" || !(_cleanFloat(product.ebayPrice) > 0)) product.ebayPrice = finalPrice;
						product.price_source = "calculated";
						pricedAnything = true;
					}
				}
				if (Array.isArray(product.variants)) product.variants.forEach((v) => {
					if (!v) return;
					if (v.priceVerified === false) {
						if (v.price_source !== "manual") {
							delete v.finalPrice;
							delete v.ebayPrice;
							delete v.raw_supplier_price;
						}
						return;
					}
					const raw = _cleanFloat(v.raw_supplier_price) || _cleanFloat(v.price) || (v.priceVerified === void 0 ? baseRaw : 0);
					if (raw > 0) v.raw_supplier_price = raw;
					const manualVariant = v.price_source === "manual" || _cleanFloat(v.ebayPrice) > 0 && v.price_source !== "calculated";
					if (raw > 0 && !manualVariant) {
						const vFinal = priceFromRaw(raw, ruleEntry, shipping);
						if (vFinal !== null) {
							v.finalPrice = vFinal;
							v.ebayPrice = vFinal;
							v.price_source = "calculated";
							pricedAnything = true;
						}
					}
				});
				product.pricingRuleVersion = ruleEntry.ruleVersion ?? null;
				return {
					priced: pricedAnything,
					reason: pricedAnything ? null : "no_valid_raw_price",
					ruleVersion: ruleEntry.ruleVersion ?? null
				};
			}
			/**
			* Async convenience wrapper: loads the synced rules cache from
			* chrome.storage.local and applies it. This is what injectors/panels call.
			*
			* @param {object} product
			* @param {string} supplierKey
			* @returns {Promise<{ priced: boolean, reason: string|null, ruleVersion: number|null }>}
			*/
			/** Ask the background to sync the rules now. Resolves false on any failure. */
			function _forceRuleSync() {
				return new Promise((resolve) => {
					try {
						chrome.runtime.sendMessage({ action: "FORCE_PRICING_SYNC" }, (resp) => {
							chrome.runtime.lastError;
							resolve(!!(resp && resp.success));
						});
					} catch (_) {
						resolve(false);
					}
				});
			}
			async function _getSyncStatus() {
				try {
					return (await new Promise((resolve) => chrome.storage.local.get("pricingRulesSyncStatus", resolve))).pricingRulesSyncStatus || null;
				} catch (_) {
					return null;
				}
			}
			async function applyToProduct(product, supplierKey) {
				let rulesCache = await getRulesCache();
				let outcome = applyWithRules(product, rulesCache, supplierKey);
				if (!outcome.priced && outcome.reason === "no_rule_synced") {
					await _forceRuleSync();
					rulesCache = await getRulesCache();
					outcome = applyWithRules(product, rulesCache, supplierKey);
				}
				if (product) if (outcome.priced) delete product.pricingIssue;
				else {
					product.pricingIssue = { reason: outcome.reason };
					if (outcome.reason === "no_rule_synced") {
						product.pricingIssue.sync = await _getSyncStatus();
						console.warn("[SSPricingApply] rule sync status:", JSON.stringify(product.pricingIssue.sync));
					}
				}
				if (!outcome.priced && outcome.reason === "no_rule_synced") console.warn(`[SSPricingApply] No synced pricing rule for "${product && product.supplierKey}". Log in and configure Supplier Pricing in the dashboard — products are NOT priced with defaults.`);
				else if (!outcome.priced && outcome.reason === "unsupported_currency") console.warn(`[SSPricingApply] Product currency "${product && product.currency}" is not USD — left unpriced (currency conversion is not supported).`);
				else if (!outcome.priced && outcome.reason === "no_supplier_key") console.warn("[SSPricingApply] Could not determine the supplier for this product (no supplierKey/supplier/url/ASIN) — it was left unpriced.");
				return outcome;
			}
			const api = {
				applyToProduct,
				applyWithRules,
				priceFromRaw,
				resolveSupplierKey,
				getRulesCache,
				CACHE_KEY
			};
			root.SSPricingApply = api;
			if (typeof module !== "undefined" && module.exports) module.exports = api;
		})(typeof window !== "undefined" ? window : globalThis);
	})))();
	window.SSSkuEngine = (() => {
		const MAX_LEN = 50;
		function _clean(s, maxChars) {
			return String(s || "").toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, maxChars || 8);
		}
		function _hash32(str) {
			let h = 2166136261;
			for (let i = 0; i < str.length; i++) {
				h ^= str.charCodeAt(i);
				h = h * 16777619 >>> 0;
			}
			return (h % 2176782336).toString(36).toUpperCase().padStart(6, "0");
		}
		/**
		* Build human-readable SKU.
		* Single:    buildReadable('B08XYZ', {})           → 'AMZ-B08XYZ'
		* Variation: buildReadable('B08XYZ', {Color:{productName:'Red'}, Size:{productName:'L'}})
		*                                                  → 'AMZ-B08XYZ-COLO-RED-SIZE-L'
		* @param {string} parentAsin
		* @param {object} attrs  — { "Color": { productName: "Red" }, ... } or flat { "Color": "Red" }
		* @param {string} [supplier] — default 'AZS'
		*/
		function buildReadable(parentAsin, attrs, supplier) {
			supplier = (supplier || "AZS").toUpperCase().slice(0, 4);
			const root = supplier + "-" + String(parentAsin || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
			const parts = Object.keys(attrs || {}).sort().map((k) => {
				const rawVal = attrs[k];
				const val = rawVal && typeof rawVal === "object" ? rawVal.productName || "" : String(rawVal || "");
				return _clean(k, 4) + "-" + _clean(val, 16);
			});
			const readable = parts.length ? root + "-" + parts.join("-") : root;
			if (readable.length <= MAX_LEN) return readable;
			const hashParts = Object.keys(attrs || {}).sort().map((k) => {
				const rawVal = attrs[k];
				const val = rawVal && typeof rawVal === "object" ? rawVal.productName || "" : String(rawVal || "");
				return k + ":" + val;
			});
			const suffix = "-" + _hash32(root + "|" + hashParts.join("|"));
			return root.slice(0, MAX_LEN - suffix.length) + suffix;
		}
		/**
		* Supplier key → SKU prefix. Pure lookup, no algorithm change:
		* 'amazon' (and unknown/missing — back-compat) → 'AZS', 'walmart' → 'WMS',
		* future suppliers → first 3 alphanumeric chars uppercased.
		* @param {string} [supplier] — normalized product.supplier
		*/
		function prefixFor(supplier) {
			const s = String(supplier || "").toLowerCase();
			if (!s || s === "amazon") return "AZS";
			if (s === "walmart") return "WMS";
			return s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "AZS";
		}
		/**
		* Return the readable SKU directly for eBay Custom Label.
		* Do not base64 encode as it makes Custom Labels unreadable.
		*/
		function encodeForEbay(readableSku) {
			return String(readableSku || "").trim();
		}
		/**
		* Fallback SKU root for products with no supplier ID: deterministic hash of
		* the cleaned title ("T" + 6-char base36). Without this, every ID-less
		* product produced the same "<PREFIX>-" root, colliding in the DB upsert
		* (ON CONFLICT (user_id, sku)). Deterministic on purpose — re-scanning the
		* same product yields the same SKU, so duplicate detection still works.
		* @param {string} title
		* @returns {string} e.g. 'T1A2B3C', or '' when the title is empty too
		*/
		function fallbackRootFromTitle(title) {
			const cleaned = String(title || "").toUpperCase().replace(/[^A-Z0-9]+/g, "");
			if (!cleaned) return "";
			return "T" + _hash32(cleaned);
		}
		return {
			buildReadable,
			encodeForEbay,
			prefixFor,
			fallbackRootFromTitle,
			MAX_LEN
		};
	})();
	//#endregion
	//#region common/variation-normalizer.js
	window.SSVariationNormalizer = (() => {
		"use strict";
		const SEP = "";
		const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u00ad\u2060\ufeff]/g;
		function _text(value) {
			if (value == null) return "";
			if (typeof value === "object") return String(value.productName ?? value.value ?? value.name ?? "").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
			return String(value).replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
		}
		function normalizeLabel(label) {
			let s = _text(label).replace(/[:]+$/g, "");
			if (!s) return "";
			s = s.replace(/^variation[_\s-]*/i, "");
			s = s.replace(/^actual[_\s-]*/i, "");
			s = s.replace(/^clothing[_\s-]*/i, "");
			s = s.replace(/_/g, " ").replace(/\s+/g, " ").trim();
			const low = s.toLowerCase();
			if ([
				"colour",
				"color name",
				"colour name"
			].includes(low)) return "Color";
			if (["size name", "variation size name"].includes(low)) return "Size";
			if (low === "style name") return "Style";
			return s.replace(/\b\w/g, (ch) => ch.toUpperCase());
		}
		function normalizeValue(value) {
			return _text(value);
		}
		function _optionValuesFrom(source) {
			const out = {};
			if (!source || typeof source !== "object") return out;
			for (const [rawKey, rawValue] of Object.entries(source)) {
				const key = normalizeLabel(rawKey);
				const value = normalizeValue(rawValue);
				if (key && value) out[key] = value;
			}
			return out;
		}
		function optionValuesFromVariant(variant) {
			const direct = _optionValuesFrom(variant && variant.optionValues);
			if (Object.keys(direct).length) return direct;
			const attrs = _optionValuesFrom(variant && variant.attrs);
			if (Object.keys(attrs).length) return attrs;
			return _optionValuesFrom(variant && variant.specs);
		}
		function attrsFromOptionValues(optionValues) {
			const attrs = {};
			for (const [key, value] of Object.entries(optionValues || {})) {
				const label = normalizeLabel(key);
				const val = normalizeValue(value);
				if (label && val) attrs[label] = { productName: val };
			}
			return attrs;
		}
		function combinationKey(optionValues) {
			return Object.entries(optionValues || {}).map(([k, v]) => [normalizeLabel(k).toLowerCase(), normalizeValue(v).toLowerCase()]).filter(([k, v]) => k && v).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(SEP);
		}
		function _supplierId(variant) {
			return variant?.asinOrSupplierId || variant?.supplierVariantId || variant?.variant_asin || variant?.asin || variant?.sourceSku || "";
		}
		function _priceNumber(...values) {
			for (const value of values) {
				if (value == null || value === "") continue;
				const n = typeof value === "number" ? value : parseFloat(String(value).replace(/[^\d.-]/g, ""));
				if (!isNaN(n) && n > 0) return n;
			}
			return 0;
		}
		function _imageList(variant) {
			const arr = [];
			if (Array.isArray(variant?.finalImages)) arr.push(...variant.finalImages);
			if (Array.isArray(variant?.images)) arr.push(...variant.images);
			if (variant?.img) arr.push(variant.img);
			if (variant?.image) arr.push(variant.image);
			return Array.from(new Set(arr.filter((u) => typeof u === "string" && u.trim())));
		}
		function _mergeVariant(best, next) {
			const merged = { ...best };
			for (const key of [
				"supplierVariantId",
				"variant_asin",
				"asinOrSupplierId",
				"img",
				"imgProp",
				"sku",
				"finalSku",
				"sourceSku"
			]) if (!merged[key] && next[key]) merged[key] = next[key];
			if (!_priceNumber(merged.finalPrice, merged.ebayPrice) && _priceNumber(next.finalPrice, next.ebayPrice)) {
				merged.finalPrice = next.finalPrice;
				merged.ebayPrice = next.ebayPrice;
				if (next.price_source && !merged.price_source) merged.price_source = next.price_source;
			}
			if (!_priceNumber(merged.price, merged.raw_supplier_price) && _priceNumber(next.price, next.raw_supplier_price)) {
				merged.price = next.price;
				merged.raw_supplier_price = next.raw_supplier_price;
			}
			if ((!merged.finalImages || merged.finalImages.length === 0) && next.finalImages) merged.finalImages = next.finalImages;
			if ((!merged.images || merged.images.length === 0) && next.images) merged.images = next.images;
			return merged;
		}
		function _scoreVariant(v) {
			return Object.keys(v.optionValues || {}).length * 10 + (_supplierId(v) ? 6 : 0) + (v.sku || v.finalSku ? 5 : 0) + (_priceNumber(v.finalPrice, v.ebayPrice, v.price) ? 4 : 0) + (v.finalImages && v.finalImages.length || v.img ? 3 : 0) + (parseInt(v.quantity, 10) > 0 ? 2 : 0);
		}
		function normalizeVariant(variant, product, index) {
			const v = { ...variant || {} };
			const optionValues = optionValuesFromVariant(v);
			const attrs = attrsFromOptionValues(optionValues);
			const combo = combinationKey(optionValues);
			const parentId = product?.sourceId || product?.parentAsin || product?.asin || product?.productId || "";
			const supplier = product?.supplier || product?.marketplace || "amazon";
			const supplierPrefix = window.SSSkuEngine?.prefixFor ? window.SSSkuEngine.prefixFor(supplier) : supplier;
			const generatedSku = parentId && window.SSSkuEngine ? window.SSSkuEngine.buildReadable(parentId, attrs, supplierPrefix) : "";
			const finalSku = v.finalSku || v.sku || v.ebaySku || generatedSku || _supplierId(v) || "";
			const images = _imageList(v);
			const sourcePrice = _priceNumber(v.raw_supplier_price, v.sourcePrice, v.price);
			const finalPrice = _priceNumber(v.finalPrice, v.ebayPrice, v.calculatedPrice);
			const supplierVariantId = _supplierId(v);
			const variationId = v.variationId || supplierVariantId || combo || `variant-${index}`;
			return {
				...v,
				variationId,
				asinOrSupplierId: supplierVariantId || null,
				supplierVariantId: supplierVariantId || v.supplierVariantId || null,
				variant_asin: v.variant_asin || supplierVariantId || null,
				sourceSku: v.sourceSku || supplierVariantId || null,
				generatedSku: v.generatedSku || generatedSku || null,
				finalSku: finalSku || null,
				sku: finalSku || v.sku || null,
				optionValues,
				attrs,
				combinationKey: combo || (supplierVariantId ? `id=${String(supplierVariantId).toLowerCase()}` : `idx=${index}`),
				sourcePrice,
				calculatedPrice: _priceNumber(v.calculatedPrice, v.finalPrice),
				finalPrice: finalPrice || v.finalPrice,
				ebayPrice: _priceNumber(v.ebayPrice) ? v.ebayPrice : v.ebayPrice,
				raw_supplier_price: sourcePrice || v.raw_supplier_price,
				images,
				finalImages: Array.isArray(v.finalImages) && v.finalImages.length ? v.finalImages : images,
				imgProp: v.imgProp ? normalizeLabel(v.imgProp) : null,
				img: v.img || images[0] || null,
				quantity: v.quantity != null ? v.quantity : 1,
				isDeleted: v.isDeleted === true || v.deleted === true
			};
		}
		function normalizeProduct(product, options = {}) {
			const p = { ...product || {} };
			if (p.specifications && !p.specs) p.specs = p.specifications;
			const source = Array.isArray(p.variants) ? p.variants : [];
			const dropDeleted = options.dropDeleted !== false;
			const dropInvalid = options.dropInvalid === true;
			const dedupe = options.dedupe !== false;
			const warnings = [];
			const rows = [];
			source.forEach((variant, index) => {
				const row = normalizeVariant(variant, p, index);
				if (dropDeleted && row.isDeleted) return;
				if (dropInvalid && Object.keys(row.optionValues).length === 0 && source.length > 1) {
					warnings.push({
						type: "missing-options",
						index,
						variationId: row.variationId
					});
					return;
				}
				rows.push(row);
			});
			let variants = rows;
			if (dedupe) {
				const byCombo = /* @__PURE__ */ new Map();
				for (const row of rows) {
					const key = row.combinationKey;
					if (!byCombo.has(key)) {
						byCombo.set(key, row);
						continue;
					}
					const prev = byCombo.get(key);
					warnings.push({
						type: "duplicate-combination",
						combinationKey: key,
						kept: prev.variationId,
						dropped: row.variationId
					});
					byCombo.set(key, _scoreVariant(row) > _scoreVariant(prev) ? _mergeVariant(row, prev) : _mergeVariant(prev, row));
				}
				variants = Array.from(byCombo.values());
			}
			p.variants = variants;
			p.hasVariants = variants.length > 1;
			p.variationCount = variants.length;
			if (warnings.length) p.variationNormalizationWarnings = warnings;
			else delete p.variationNormalizationWarnings;
			return p;
		}
		function validateUniqueCombinations(variants) {
			const seen = /* @__PURE__ */ new Map();
			const duplicates = [];
			(variants || []).forEach((variant, index) => {
				if (variant?.isDeleted || variant?.deleted) return;
				const key = (variant.combinationKey ? variant : normalizeVariant(variant, {}, index)).combinationKey;
				if (seen.has(key)) duplicates.push({
					key,
					firstIndex: seen.get(key),
					index
				});
				else seen.set(key, index);
			});
			return {
				valid: duplicates.length === 0,
				duplicates
			};
		}
		return {
			normalizeLabel,
			normalizeValue,
			optionValuesFromVariant,
			attrsFromOptionValues,
			combinationKey,
			normalizeVariant,
			normalizeProduct,
			validateUniqueCombinations
		};
	})();
	//#endregion
	//#region common/performance.js
	var require_performance = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var PerformanceUtils = (() => {
			const memoryCache = /* @__PURE__ */ new Map();
			const cacheTimestamps = /* @__PURE__ */ new Map();
			const DEFAULT_TTL = 300 * 1e3;
			/**
			* Get item from cache with TTL check
			* @param {string} key - Cache key
			* @param {number} ttl - Time to live in ms (default: 5 min)
			* @returns {any|null} Cached value or null if expired/missing
			*/
			function getCached(key, ttl = DEFAULT_TTL) {
				if (!memoryCache.has(key)) return null;
				const timestamp = cacheTimestamps.get(key) || 0;
				if (Date.now() - timestamp > ttl) {
					memoryCache.delete(key);
					cacheTimestamps.delete(key);
					return null;
				}
				return memoryCache.get(key);
			}
			/**
			* Set item in cache
			* @param {string} key - Cache key
			* @param {any} value - Value to cache
			*/
			function setCache(key, value) {
				memoryCache.set(key, value);
				cacheTimestamps.set(key, Date.now());
			}
			/**
			* Clear specific cache entry or all cache
			* @param {string} [key] - Optional key to clear (clears all if omitted)
			*/
			function clearCache(key = null) {
				if (key) {
					memoryCache.delete(key);
					cacheTimestamps.delete(key);
				} else {
					memoryCache.clear();
					cacheTimestamps.clear();
				}
			}
			/**
			* Cache wrapper for async functions
			* @param {string} key - Cache key
			* @param {Function} fn - Async function to execute if not cached
			* @param {number} ttl - Time to live
			* @returns {Promise<any>}
			*/
			async function withCache(key, fn, ttl = DEFAULT_TTL) {
				const cached = getCached(key, ttl);
				if (cached !== null) return cached;
				const result = await fn();
				setCache(key, result);
				return result;
			}
			const debounceTimers = /* @__PURE__ */ new Map();
			const throttleTimestamps = /* @__PURE__ */ new Map();
			/**
			* Debounce function calls
			* @param {string} key - Unique identifier for this debounce
			* @param {Function} fn - Function to debounce
			* @param {number} delay - Delay in ms
			*/
			function debounce(key, fn, delay = 300) {
				if (debounceTimers.has(key)) clearTimeout(debounceTimers.get(key));
				debounceTimers.set(key, setTimeout(() => {
					debounceTimers.delete(key);
					fn();
				}, delay));
			}
			/**
			* Throttle function calls
			* @param {string} key - Unique identifier for this throttle
			* @param {Function} fn - Function to throttle
			* @param {number} limit - Minimum time between calls
			* @returns {boolean} True if function was executed
			*/
			function throttle(key, fn, limit = 1e3) {
				const lastCall = throttleTimestamps.get(key) || 0;
				const now = Date.now();
				if (now - lastCall >= limit) {
					throttleTimestamps.set(key, now);
					fn();
					return true;
				}
				return false;
			}
			/**
			* Create a debounced function
			* @param {Function} fn - Function to debounce
			* @param {number} delay - Delay in ms
			* @returns {Function}
			*/
			function createDebouncedFn(fn, delay = 300) {
				let timer = null;
				return function(...args) {
					if (timer) clearTimeout(timer);
					timer = setTimeout(() => {
						timer = null;
						fn.apply(this, args);
					}, delay);
				};
			}
			/**
			* Create a throttled function
			* @param {Function} fn - Function to throttle
			* @param {number} limit - Minimum time between calls
			* @returns {Function}
			*/
			function createThrottledFn(fn, limit = 1e3) {
				let lastCall = 0;
				return function(...args) {
					const now = Date.now();
					if (now - lastCall >= limit) {
						lastCall = now;
						return fn.apply(this, args);
					}
				};
			}
			/**
			* Fetch with timeout, retry, and exponential backoff
			* @param {string} url - URL to fetch
			* @param {RequestInit} options - Fetch options
			* @param {Object} config - Retry configuration
			* @returns {Promise<Response>}
			*/
			async function fetchWithRetry(url, options = {}, config = {}) {
				const { maxRetries = 3, baseDelay = 1e3, timeout = 3e4, retryOn5xx = true } = config;
				let lastError;
				for (let attempt = 0; attempt <= maxRetries; attempt++) {
					try {
						const controller = new AbortController();
						const timeoutId = setTimeout(() => controller.abort(), timeout);
						const response = await fetch(url, {
							...options,
							signal: controller.signal
						});
						clearTimeout(timeoutId);
						if (response.ok || response.status >= 400 && response.status < 500) return response;
						if (!retryOn5xx) return response;
						lastError = /* @__PURE__ */ new Error(`HTTP ${response.status}: ${response.statusText}`);
					} catch (err) {
						lastError = err;
						if (err.name === "AbortError") console.warn(`[PerformanceUtils] Request timeout (attempt ${attempt + 1}/${maxRetries + 1})`);
					}
					if (attempt < maxRetries) await sleep(baseDelay * Math.pow(2, attempt));
				}
				throw lastError;
			}
			/**
			* Sleep for a given duration
			* @param {number} ms - Milliseconds to sleep
			* @returns {Promise<void>}
			*/
			function sleep(ms) {
				return new Promise((resolve) => setTimeout(resolve, ms));
			}
			/**
			* Wait for a condition to be true
			* @param {Function} condition - Function that returns boolean
			* @param {Object} options - Options
			* @returns {Promise<void>}
			*/
			async function waitFor(condition, options = {}) {
				const { timeout = 1e4, interval = 100 } = options;
				const start = Date.now();
				while (Date.now() - start < timeout) {
					if (condition()) return;
					await sleep(interval);
				}
				throw new Error("Condition not met within timeout");
			}
			/**
			* Run multiple promises with concurrency limit
			* @param {Array<Function>} tasks - Array of functions returning promises
			* @param {number} concurrency - Max concurrent tasks
			* @returns {Promise<Array>}
			*/
			async function parallelLimit(tasks, concurrency = 3) {
				const results = [];
				const running = [];
				for (const task of tasks) {
					const promise = task().then((result) => {
						running.splice(running.indexOf(promise), 1);
						return result;
					});
					running.push(promise);
					results.push(promise);
					if (running.length >= concurrency) await Promise.race(running);
				}
				return Promise.all(results);
			}
			/**
			* Retry a function with exponential backoff
			* @param {Function} fn - Async function to retry
			* @param {Object} options - Retry options
			* @returns {Promise<any>}
			*/
			async function retry(fn, options = {}) {
				const { maxRetries = 3, baseDelay = 1e3, shouldRetry = () => true } = options;
				let lastError;
				for (let attempt = 0; attempt <= maxRetries; attempt++) try {
					return await fn(attempt);
				} catch (err) {
					lastError = err;
					if (!shouldRetry(err, attempt) || attempt >= maxRetries) throw err;
					await sleep(baseDelay * Math.pow(2, attempt));
				}
				throw lastError;
			}
			/**
			* Wait for an element to appear in the DOM
			* @param {string} selector - CSS selector
			* @param {Object} options - Options
			* @returns {Promise<Element>}
			*/
			function waitForElement(selector, options = {}) {
				const { timeout = 5e3, parent = document.body } = options;
				return new Promise((resolve, reject) => {
					const existing = document.querySelector(selector);
					if (existing) return resolve(existing);
					const observer = new MutationObserver(() => {
						const element = document.querySelector(selector);
						if (element) {
							observer.disconnect();
							resolve(element);
						}
					});
					observer.observe(parent, {
						childList: true,
						subtree: true
					});
					setTimeout(() => {
						observer.disconnect();
						reject(/* @__PURE__ */ new Error(`Element ${selector} not found within ${timeout}ms`));
					}, timeout);
				});
			}
			/**
			* Batch DOM reads to avoid layout thrashing
			* @param {Function} fn - Function with DOM reads
			* @returns {Promise<any>}
			*/
			function batchRead(fn) {
				return new Promise((resolve) => {
					requestAnimationFrame(() => {
						resolve(fn());
					});
				});
			}
			/**
			* Batch DOM writes to avoid layout thrashing
			* @param {Function} fn - Function with DOM writes
			* @returns {Promise<void>}
			*/
			function batchWrite(fn) {
				return new Promise((resolve) => {
					requestAnimationFrame(() => {
						fn();
						resolve();
					});
				});
			}
			const performanceMarks = /* @__PURE__ */ new Map();
			/**
			* Start performance measurement
			* @param {string} label - Measurement label
			*/
			function perfStart(label) {
				performanceMarks.set(label, performance.now());
			}
			/**
			* End performance measurement and log
			* @param {string} label - Measurement label
			* @returns {number} Duration in ms
			*/
			function perfEnd(label) {
				const start = performanceMarks.get(label);
				if (!start) return 0;
				const duration = performance.now() - start;
				performanceMarks.delete(label);
				console.log(`⏱️ [PERF] ${label}: ${duration.toFixed(2)}ms`);
				return duration;
			}
			/**
			* Measure async function execution time
			* @param {string} label - Measurement label
			* @param {Function} fn - Async function to measure
			* @returns {Promise<any>}
			*/
			async function measure(label, fn) {
				perfStart(label);
				try {
					return await fn();
				} finally {
					perfEnd(label);
				}
			}
			return Object.freeze({
				getCached,
				setCache,
				clearCache,
				withCache,
				debounce,
				throttle,
				createDebouncedFn,
				createThrottledFn,
				fetchWithRetry,
				sleep,
				waitFor,
				parallelLimit,
				retry,
				waitForElement,
				batchRead,
				batchWrite,
				perfStart,
				perfEnd,
				measure
			});
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = PerformanceUtils;
		if (typeof self !== "undefined") self.PerformanceUtils = PerformanceUtils;
		if (typeof window !== "undefined") window.PerformanceUtils = PerformanceUtils;
	}));
	//#endregion
	//#region common/storage.js
	var require_storage = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var StorageHelper = (() => {
			const KEYS = {
				WATERMARKED_IMAGES: "watermarkedImages",
				USER_STICKERS: "userStickers",
				THEME: "snipeEditorTheme",
				ADMIN_AUTH: "adminAuth",
				ADMIN_SETTINGS: "adminSettings",
				ANALYTICS: "analytics",
				FIRST_INSTALL: "firstInstall",
				USER_ROLE: "userRole",
				LICENSE_KEY: "licenseKey",
				LISTED_COUNT: "listedCount",
				AUTO_WATERMARK_ENABLED: "autoWatermarkEnabled"
			};
			/**
			* Get data from chrome.storage.local
			* @param {string|string[]} keys - Single key or array of keys
			* @returns {Promise<any>} Retrieved data
			*/
			async function getLocal(keys) {
				try {
					const result = await chrome.storage.local.get(keys);
					return Array.isArray(keys) ? result : result[keys];
				} catch (error) {
					console.error("Storage getLocal error:", error);
					throw error;
				}
			}
			/**
			* Set data in chrome.storage.local
			* @param {Object} items - Key-value pairs to store
			* @returns {Promise<void>}
			*/
			async function setLocal(items) {
				try {
					await chrome.storage.local.set(items);
				} catch (error) {
					console.error("Storage setLocal error:", error);
					throw error;
				}
			}
			/**
			* Remove data from chrome.storage.local
			* @param {string|string[]} keys - Keys to remove
			* @returns {Promise<void>}
			*/
			async function removeLocal(keys) {
				try {
					await chrome.storage.local.remove(keys);
				} catch (error) {
					console.error("Storage removeLocal error:", error);
					throw error;
				}
			}
			/**
			* Get data from chrome.storage.sync
			* @param {string|string[]} keys - Single key or array of keys
			* @returns {Promise<any>} Retrieved data
			*/
			async function getSync(keys) {
				try {
					const result = await chrome.storage.sync.get(keys);
					return Array.isArray(keys) ? result : result[keys];
				} catch (error) {
					console.error("Storage getSync error:", error);
					throw error;
				}
			}
			/**
			* Set data in chrome.storage.sync
			* @param {Object} items - Key-value pairs to store
			* @returns {Promise<void>}
			*/
			async function setSync(items) {
				try {
					await chrome.storage.sync.set(items);
				} catch (error) {
					console.error("Storage setSync error:", error);
					throw error;
				}
			}
			/**
			* Clear all chrome.storage.local data
			* @returns {Promise<void>}
			*/
			async function clearLocal() {
				try {
					await chrome.storage.local.clear();
				} catch (error) {
					console.error("Storage clearLocal error:", error);
					throw error;
				}
			}
			/**
			* Export all settings as JSON
			* @returns {Promise<Object>} All settings
			*/
			async function exportSettings() {
				try {
					return await getLocal([
						KEYS.ADMIN_SETTINGS,
						KEYS.THEME,
						KEYS.USER_ROLE
					]);
				} catch (error) {
					console.error("Export settings error:", error);
					throw error;
				}
			}
			/**
			* Import settings from JSON
			* @param {Object} settings - Settings object to import
			* @returns {Promise<void>}
			*/
			async function importSettings(settings) {
				try {
					await setLocal(settings);
				} catch (error) {
					console.error("Import settings error:", error);
					throw error;
				}
			}
			return {
				KEYS,
				getLocal,
				setLocal,
				removeLocal,
				getSync,
				setSync,
				clearLocal,
				exportSettings,
				importSettings
			};
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = StorageHelper;
	}));
	//#endregion
	//#region common/ui.js
	var require_ui = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var UIHelper = (() => {
			const typingTimers = /* @__PURE__ */ new Map();
			/**
			* Show toast notification
			* @param {string} message - Message to display
			* @param {string} type - Type: 'success', 'error', 'info', 'warning'
			* @param {number} duration - Duration in ms (default 3000)
			*/
			function showToast(message, type = "info", duration = 3e3) {
				let container = document.getElementById("toast-container");
				if (!container) {
					container = document.createElement("div");
					container.id = "toast-container";
					container.className = "toast-container";
					container.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 2147483647;
        display: flex;
        flex-direction: column;
        gap: 10px;
      `;
					document.body.appendChild(container);
				}
				const toast = document.createElement("div");
				toast.className = `toast ${type}`;
				const icons = {
					success: "✓",
					error: "✕",
					info: "ℹ️",
					warning: "!"
				};
				const icon = document.createElement("span");
				icon.className = "toast-icon";
				icon.textContent = icons[type] || icons.info;
				const text = document.createElement("span");
				text.className = "toast-message";
				text.textContent = String(message || "");
				toast.append(icon, text);
				toast.style.cssText = `
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 20px;
      border-radius: 8px;
      background: ${getToastColor(type)};
      color: white;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      font-size: 14px;
      font-weight: 500;
      opacity: 0;
      transform: translateX(100px);
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    `;
				container.appendChild(toast);
				setTimeout(() => {
					toast.style.opacity = "1";
					toast.style.transform = "translateX(0)";
				}, 10);
				setTimeout(() => {
					toast.style.opacity = "0";
					toast.style.transform = "translateX(100px)";
					setTimeout(() => {
						if (toast.parentNode) toast.parentNode.removeChild(toast);
					}, 300);
				}, duration);
			}
			function getToastColor(type) {
				const colors = {
					success: "#28a745",
					error: "#dc3545",
					info: "#17a2b8",
					warning: "#ffc107"
				};
				return colors[type] || colors.info;
			}
			/**
			* Show loading overlay
			* @param {string} message - Loading message
			*/
			function showLoading(message = "Processing...") {
				let overlay = document.getElementById("global-loading-overlay");
				if (!overlay) {
					overlay = document.createElement("div");
					overlay.id = "global-loading-overlay";
					overlay.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
          <div class="spinner"></div>
          <div class="loading-text" style="color: white; font-size: 16px; font-weight: 500;">${message}</div>
        </div>
      `;
					overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.7);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2147483646;
      `;
					document.body.appendChild(overlay);
					const style = document.createElement("style");
					style.textContent = `
        .spinner {
          width: 48px;
          height: 48px;
          border: 4px solid rgba(255,255,255,0.1);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `;
					document.head.appendChild(style);
				} else {
					overlay.querySelector(".loading-text").textContent = message;
					overlay.style.display = "flex";
				}
			}
			/**
			* Hide loading overlay
			*/
			function hideLoading() {
				const overlay = document.getElementById("global-loading-overlay");
				if (overlay) overlay.style.display = "none";
			}
			/**
			* Show confirmation dialog
			* @param {string} message - Confirmation message
			* @param {string} confirmText - Confirm button text
			* @param {string} cancelText - Cancel button text
			* @returns {Promise<boolean>} True if confirmed
			*/
			function confirm(message, confirmText = "Confirm", cancelText = "Cancel") {
				return new Promise((resolve) => {
					const modal = document.createElement("div");
					modal.className = "confirm-modal";
					modal.innerHTML = `
        <div class="confirm-backdrop"></div>
        <div class="confirm-dialog">
          <div class="confirm-message">${message}</div>
          <div class="confirm-actions">
            <button class="btn-cancel">${cancelText}</button>
            <button class="btn-confirm">${confirmText}</button>
          </div>
        </div>
      `;
					modal.style.cssText = `
        position: fixed;
        inset: 0;
        z-index: 2147483645;
        display: flex;
        align-items: center;
        justify-content: center;
      `;
					const style = document.createElement("style");
					style.textContent = `
        .confirm-backdrop {
          position: absolute;
          inset: 0;
          background: rgba(0,0,0,0.5);
          backdrop-filter: blur(4px);
        }
        .confirm-dialog {
          position: relative;
          background: white;
          border-radius: 12px;
          padding: 24px;
          max-width: 400px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.3);
        }
        .confirm-message {
          font-size: 16px;
          color: #1a1a1a;
          margin-bottom: 20px;
          line-height: 1.5;
        }
        .confirm-actions {
          display: flex;
          gap: 12px;
          justify-content: flex-end;
        }
        .confirm-actions button {
          padding: 10px 20px;
          border: none;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn-cancel {
          background: #e2e8f0;
          color: #64748b;
        }
        .btn-cancel:hover {
          background: #cbd5e1;
        }
        .btn-confirm {
          background: #1a73e8;
          color: white;
        }
        .btn-confirm:hover {
          background: #1557b0;
        }
      `;
					document.head.appendChild(style);
					document.body.appendChild(modal);
					modal.querySelector(".btn-cancel").addEventListener("click", () => {
						document.body.removeChild(modal);
						resolve(false);
					});
					modal.querySelector(".btn-confirm").addEventListener("click", () => {
						document.body.removeChild(modal);
						resolve(true);
					});
					modal.querySelector(".confirm-backdrop").addEventListener("click", () => {
						document.body.removeChild(modal);
						resolve(false);
					});
				});
			}
			/**
			* Create and download a file
			* @param {string} content - File content
			* @param {string} filename - Filename
			* @param {string} mimeType - MIME type
			*/
			function downloadFile(content, filename, mimeType = "text/plain") {
				const blob = new Blob([content], { type: mimeType });
				const url = URL.createObjectURL(blob);
				const a = document.createElement("a");
				a.href = url;
				a.download = filename;
				a.click();
				URL.revokeObjectURL(url);
			}
			/**
			* Copy text to clipboard
			* @param {string} text - Text to copy
			* @returns {Promise<boolean>} Success status
			*/
			async function copyToClipboard(text) {
				try {
					await navigator.clipboard.writeText(text);
					showToast("Copied to clipboard!", "success");
					return true;
				} catch (error) {
					console.error("Copy to clipboard failed:", error);
					showToast("Failed to copy", "error");
					return false;
				}
			}
			/**
			* Format date to readable string
			* @param {Date|string|number} date - Date to format
			* @returns {string} Formatted date
			*/
			function formatDate(date) {
				return new Date(date).toLocaleDateString("en-US", {
					year: "numeric",
					month: "short",
					day: "numeric",
					hour: "2-digit",
					minute: "2-digit"
				});
			}
			/**
			* Debounce function
			* @param {Function} func - Function to debounce
			* @param {number} wait - Wait time in ms
			* @returns {Function} Debounced function
			*/
			function debounce(func, wait) {
				let timeout;
				return function executedFunction(...args) {
					const later = () => {
						clearTimeout(timeout);
						func(...args);
					};
					clearTimeout(timeout);
					timeout = setTimeout(later, wait);
				};
			}
			return {
				showToast,
				showLoading,
				hideLoading,
				confirm,
				downloadFile,
				copyToClipboard,
				formatDate,
				debounce,
				showTitleSelectionPopup,
				selectTitle,
				renderInlineTitles
			};
			function showTitleSelectionPopup(titles) {
				console.warn("[UIHelper] Deprecated: showTitleSelectionPopup is disabled. Routing to inline title rendering.");
				return renderInlineTitles(titles);
			}
			function selectTitle(titleValue, optionElement) {
				if (!titleValue) return;
				document.querySelectorAll(".title-option").forEach((opt) => {
					opt.classList.remove("selected");
				});
				optionElement?.classList.add("selected");
				const titleDisplay = document.getElementById("ai-generated-title");
				const titleCounter = document.getElementById("ai-title-counter");
				const copyBtn = document.getElementById("copy-title-btn");
				if (titleDisplay) {
					titleDisplay.innerText = titleValue;
					titleDisplay.classList.add("has-title");
				}
				if (titleCounter) titleCounter.textContent = `${titleValue.length} characters`;
				if (copyBtn) copyBtn.style.display = "inline-flex";
				if (chrome && chrome.storage) chrome.storage.local.set({
					selectedEbayTitle: titleValue,
					selectedTitleTimestamp: Date.now()
				}, () => {
					console.log("[UIHelper] Selected title saved to storage:", titleValue);
				});
				showToast("Title selected! Ready to paste on eBay.", "success");
				setTimeout(() => {
					const popup = document.getElementById("title-selection-popup");
					if (popup) popup.style.display = "none";
				}, 500);
				navigator.clipboard.writeText(titleValue).catch((err) => {
					console.warn("[UIHelper] Could not copy to clipboard:", err);
				});
			}
			function typeIntoElement(element, text, speed = 10) {
				if (!element) return;
				if (typingTimers.has(element)) {
					clearInterval(typingTimers.get(element));
					typingTimers.delete(element);
				}
				if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
					element.textContent = text;
					element.classList.remove("typing-active");
					return;
				}
				element.textContent = "";
				element.classList.add("typing-active");
				let i = 0;
				const timer = setInterval(() => {
					if (i < text.length) {
						i++;
						element.textContent = text.slice(0, i);
					} else {
						clearInterval(timer);
						typingTimers.delete(element);
						element.classList.remove("typing-active");
					}
				}, speed);
				typingTimers.set(element, timer);
			}
			function selectTitleFromSlot(titleStr, selectedOptionNum) {
				if (chrome && chrome.storage) chrome.storage.local.set({
					selectedEbayTitle: titleStr,
					generatedAt: Date.now()
				});
				const titleDisplay = document.getElementById("ai-generated-title");
				const titleCounter = document.getElementById("ai-title-counter");
				if (titleDisplay) {
					typeIntoElement(titleDisplay, titleStr, 5);
					titleDisplay.classList.add("has-title");
					if (titleCounter) titleCounter.innerHTML = `${titleStr.length} / 80 chars <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>`;
				}
				for (let i = 1; i <= 3; i++) {
					const card = document.getElementById(`ai-title-option-${i}`);
					const useBtn = document.getElementById(`ai-title-option-${i}-use`);
					if (card && useBtn) if (i === selectedOptionNum) {
						card.classList.add("selected");
						useBtn.textContent = "Selected";
					} else {
						card.classList.remove("selected");
						useBtn.textContent = "Use Title";
					}
				}
			}
			function populateStaticTitleSlots(titles) {
				console.debug("[Titles] populateStaticTitleSlots called");
				let normalizedTitles = [];
				if (Array.isArray(titles)) normalizedTitles = titles;
				else if (titles && Array.isArray(titles.titles)) normalizedTitles = titles.titles;
				else if (titles && titles.data && Array.isArray(titles.data.titles)) normalizedTitles = titles.data.titles;
				if (!normalizedTitles || normalizedTitles.length === 0) return;
				const bestTitleStr = typeof normalizedTitles[0] === "object" ? normalizedTitles[0].title : normalizedTitles[0];
				if (chrome && chrome.storage) chrome.storage.local.set({
					selectedEbayTitle: bestTitleStr,
					generatedAt: Date.now()
				});
				const titleDisplay = document.getElementById("ai-generated-title");
				const titleCounter = document.getElementById("ai-title-counter");
				if (titleDisplay) {
					titleDisplay.classList.add("has-title");
					typeIntoElement(titleDisplay, bestTitleStr, 10);
					if (titleCounter) titleCounter.innerHTML = `${bestTitleStr.length} / 80 chars <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>`;
				}
				for (let i = 0; i < 3; i++) {
					if (i >= normalizedTitles.length) break;
					const titleItem = normalizedTitles[i];
					const titleStr = typeof titleItem === "object" ? titleItem.title : titleItem;
					const optionNum = i + 1;
					const card = document.getElementById(`ai-title-option-${optionNum}`);
					const textEl = document.getElementById(`ai-title-option-${optionNum}-text`);
					const countEl = document.getElementById(`ai-title-option-${optionNum}-count`);
					const useBtn = document.getElementById(`ai-title-option-${optionNum}-use`);
					const copyBtn = document.getElementById(`ai-title-option-${optionNum}-copy`);
					if (card && textEl && countEl && useBtn && copyBtn) {
						textEl.classList.remove("text-muted");
						typeIntoElement(textEl, titleStr, 10);
						countEl.textContent = `${titleStr.length} chars`;
						countEl.className = titleStr.length > 80 ? "warning" : "";
						card.classList.remove("selected");
						if (i === 0) {
							card.classList.add("selected");
							useBtn.textContent = "Selected";
						} else useBtn.textContent = "Use Title";
						useBtn.onclick = () => selectTitleFromSlot(titleStr, optionNum);
						card.onclick = (e) => {
							if (!e.target.closest(".inline-title-copy") && !e.target.closest(".inline-title-use")) selectTitleFromSlot(titleStr, optionNum);
						};
						copyBtn.onclick = (e) => {
							e.stopPropagation();
							navigator.clipboard.writeText(titleStr);
							const originalText = copyBtn.textContent;
							copyBtn.textContent = "Copied!";
							setTimeout(() => {
								copyBtn.textContent = originalText;
							}, 2e3);
						};
					}
				}
			}
			function renderInlineTitles(titles) {
				return populateStaticTitleSlots(titles);
			}
		})();
		if (typeof window !== "undefined") window.UIHelper = UIHelper;
		if (typeof module !== "undefined" && module.exports) module.exports = UIHelper;
	}));
	//#endregion
	//#region common/analytics.js
	var require_analytics = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var Analytics = (() => {
			const LOG_KEY = "analyticsLogs";
			const USAGE_KEY = "analyticsUsage";
			/**
			* Log levels
			*/
			const LogLevel = {
				INFO: "INFO",
				WARNING: "WARNING",
				ERROR: "ERROR",
				DEBUG: "DEBUG"
			};
			/**
			* Log an event
			* @param {string} level - Log level
			* @param {string} message - Log message
			* @param {Object} metadata - Additional metadata
			*/
			async function log(level, message, metadata = {}) {
				try {
					const entry = {
						timestamp: (/* @__PURE__ */ new Date()).toISOString(),
						level,
						message,
						metadata
					};
					const logs = (await chrome.storage.local.get(LOG_KEY))[LOG_KEY] || [];
					logs.push(entry);
					const trimmedLogs = logs.slice(-1e3);
					await chrome.storage.local.set({ [LOG_KEY]: trimmedLogs });
					console.log(`[${level}] ${message}`, metadata);
				} catch (error) {
					console.error("Analytics log error:", error);
				}
			}
			/**
			* Log info message
			* @param {string} message - Message
			* @param {Object} metadata - Metadata
			*/
			function info(message, metadata = {}) {
				return log(LogLevel.INFO, message, metadata);
			}
			/**
			* Log warning message
			* @param {string} message - Message
			* @param {Object} metadata - Metadata
			*/
			function warn(message, metadata = {}) {
				return log(LogLevel.WARNING, message, metadata);
			}
			/**
			* Log error message
			* @param {string} message - Message
			* @param {Object} metadata - Metadata
			*/
			function error(message, metadata = {}) {
				return log(LogLevel.ERROR, message, metadata);
			}
			/**
			* Log debug message
			* @param {string} message - Message
			* @param {Object} metadata - Metadata
			*/
			function debug(message, metadata = {}) {
				return log(LogLevel.DEBUG, message, metadata);
			}
			/**
			* Track usage event
			* @param {string} action - Action name (e.g., 'image_edited', 'sticker_added')
			* @param {Object} data - Event data
			*/
			async function trackEvent(action, data = {}) {
				try {
					const usage = (await chrome.storage.local.get(USAGE_KEY))[USAGE_KEY] || {};
					if (!usage[action]) usage[action] = {
						count: 0,
						lastUsed: null,
						data: []
					};
					usage[action].count++;
					usage[action].lastUsed = (/* @__PURE__ */ new Date()).toISOString();
					usage[action].data.push({
						timestamp: (/* @__PURE__ */ new Date()).toISOString(),
						...data
					});
					usage[action].data = usage[action].data.slice(-10);
					await chrome.storage.local.set({ [USAGE_KEY]: usage });
					await info(`Event: ${action}`, data);
				} catch (error) {
					console.error("Track event error:", error);
				}
			}
			/**
			* Get all logs
			* @param {string} levelFilter - Filter by level (optional)
			* @returns {Promise<Array>} Array of log entries
			*/
			async function getLogs(levelFilter = null) {
				try {
					const logs = (await chrome.storage.local.get(LOG_KEY))[LOG_KEY] || [];
					if (levelFilter) return logs.filter((log) => log.level === levelFilter);
					return logs;
				} catch (error) {
					console.error("Get logs error:", error);
					return [];
				}
			}
			/**
			* Get usage statistics
			* @returns {Promise<Object>} Usage statistics
			*/
			async function getUsageStats() {
				try {
					return (await chrome.storage.local.get(USAGE_KEY))[USAGE_KEY] || {};
				} catch (error) {
					console.error("Get usage stats error:", error);
					return {};
				}
			}
			/**
			* Clear all logs
			* @returns {Promise<void>}
			*/
			async function clearLogs() {
				try {
					await chrome.storage.local.remove(LOG_KEY);
					await info("Logs cleared");
				} catch (error) {
					console.error("Clear logs error:", error);
				}
			}
			/**
			* Clear usage statistics
			* @returns {Promise<void>}
			*/
			async function clearUsage() {
				try {
					await chrome.storage.local.remove(USAGE_KEY);
					await info("Usage statistics cleared");
				} catch (error) {
					console.error("Clear usage error:", error);
				}
			}
			/**
			* Export logs as JSON
			* @returns {Promise<string>} JSON string of logs
			*/
			async function exportLogs() {
				try {
					const logs = await getLogs();
					return JSON.stringify(logs, null, 2);
				} catch (error) {
					console.error("Export logs error:", error);
					return "[]";
				}
			}
			/**
			* Export usage stats as JSON
			* @returns {Promise<string>} JSON string of usage stats
			*/
			async function exportUsageStats() {
				try {
					const stats = await getUsageStats();
					return JSON.stringify(stats, null, 2);
				} catch (error) {
					console.error("Export usage stats error:", error);
					return "{}";
				}
			}
			/**
			* Get summary statistics
			* @returns {Promise<Object>} Summary stats
			*/
			async function getSummary() {
				try {
					const [logs, usage] = await Promise.all([getLogs(), getUsageStats()]);
					const logsByLevel = logs.reduce((acc, log) => {
						acc[log.level] = (acc[log.level] || 0) + 1;
						return acc;
					}, {});
					const sortedUsage = Object.entries(usage).sort((a, b) => b[1].count - a[1].count).slice(0, 10);
					return {
						totalLogs: logs.length,
						logsByLevel,
						mostUsedFeatures: sortedUsage,
						totalEvents: Object.values(usage).reduce((sum, u) => sum + u.count, 0)
					};
				} catch (error) {
					console.error("Get summary error:", error);
					return {};
				}
			}
			return {
				LogLevel,
				log,
				info,
				warn,
				error,
				debug,
				trackEvent,
				getLogs,
				getUsageStats,
				clearLogs,
				clearUsage,
				exportLogs,
				exportUsageStats,
				getSummary
			};
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = Analytics;
	}));
	//#endregion
	//#region common/undo-manager.js
	var require_undo_manager = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var UndoManager = (() => {
			let undoStack = [];
			let redoStack = [];
			const MAX_HISTORY = 50;
			let isRestoring = false;
			/**
			* State snapshot structure
			* @typedef {Object} Snapshot
			* @property {string} canvasData - Canvas image data as data URL
			* @property {Array} stickers - Array of sticker states
			* @property {number} timestamp - Snapshot timestamp
			* @property {string} action - Description of action (for debugging)
			*/
			/**
			* Save current state to undo stack
			* @param {HTMLCanvasElement} canvas - Canvas element
			* @param {Array} stickers - Current stickers array
			* @param {string} action - Action description
			*/
			function saveState(canvas, stickers, action = "edit") {
				if (isRestoring) return;
				try {
					const snapshot = {
						canvasData: canvas.toDataURL("image/png"),
						stickers: JSON.parse(JSON.stringify(stickers.map((s) => ({
							x: s.x,
							y: s.y,
							w: s.w,
							h: s.h,
							opacity: s.opacity,
							rotation: s.rotation,
							name: s.name,
							imgSrc: s.img?.src || s.imgSrc
						})))),
						timestamp: Date.now(),
						action
					};
					undoStack.push(snapshot);
					if (undoStack.length > MAX_HISTORY) undoStack.shift();
					redoStack = [];
					updateButtons();
					console.log(`✅ State saved: ${action} (Stack: ${undoStack.length})`);
				} catch (error) {
					console.error("❌ Failed to save state:", error);
				}
			}
			/**
			* Undo last action
			* @param {HTMLCanvasElement} canvas - Canvas element
			* @param {Object} context - Canvas 2D context
			* @param {Array} stickers - Stickers array
			* @param {Function} drawCallback - Callback to redraw canvas
			* @returns {Promise<boolean>} Success status
			*/
			async function undo(canvas, context, stickers, drawCallback) {
				if (undoStack.length === 0) {
					console.warn("⚠️ Nothing to undo");
					return false;
				}
				try {
					isRestoring = true;
					const currentState = {
						canvasData: canvas.toDataURL("image/png"),
						stickers: JSON.parse(JSON.stringify(stickers.map((s) => ({
							x: s.x,
							y: s.y,
							w: s.w,
							h: s.h,
							opacity: s.opacity,
							rotation: s.rotation,
							name: s.name,
							imgSrc: s.img?.src || s.imgSrc
						})))),
						timestamp: Date.now(),
						action: "current"
					};
					redoStack.push(currentState);
					const previousState = undoStack.pop();
					await restoreState(canvas, context, stickers, previousState, drawCallback);
					updateButtons();
					console.log(`↶ Undo: ${previousState.action}`);
					return true;
				} catch (error) {
					console.error("❌ Undo failed:", error);
					return false;
				} finally {
					isRestoring = false;
				}
			}
			/**
			* Redo last undone action
			* @param {HTMLCanvasElement} canvas - Canvas element
			* @param {Object} context - Canvas 2D context
			* @param {Array} stickers - Stickers array
			* @param {Function} drawCallback - Callback to redraw canvas
			* @returns {Promise<boolean>} Success status
			*/
			async function redo(canvas, context, stickers, drawCallback) {
				if (redoStack.length === 0) {
					console.warn("⚠️ Nothing to redo");
					return false;
				}
				try {
					isRestoring = true;
					const currentState = {
						canvasData: canvas.toDataURL("image/png"),
						stickers: JSON.parse(JSON.stringify(stickers.map((s) => ({
							x: s.x,
							y: s.y,
							w: s.w,
							h: s.h,
							opacity: s.opacity,
							rotation: s.rotation,
							name: s.name,
							imgSrc: s.img?.src || s.imgSrc
						})))),
						timestamp: Date.now(),
						action: "current"
					};
					undoStack.push(currentState);
					const nextState = redoStack.pop();
					await restoreState(canvas, context, stickers, nextState, drawCallback);
					updateButtons();
					console.log(`↷ Redo: ${nextState.action}`);
					return true;
				} catch (error) {
					console.error("❌ Redo failed:", error);
					return false;
				} finally {
					isRestoring = false;
				}
			}
			/**
			* Restore state from snapshot
			* @param {HTMLCanvasElement} canvas - Canvas element
			* @param {Object} context - Canvas 2D context
			* @param {Array} stickers - Stickers array to update
			* @param {Snapshot} snapshot - State snapshot
			* @param {Function} drawCallback - Callback to redraw canvas
			*/
			async function restoreState(canvas, context, stickers, snapshot, drawCallback) {
				const img = new Image();
				await new Promise((resolve, reject) => {
					img.onload = resolve;
					img.onerror = reject;
					img.src = snapshot.canvasData;
				});
				context.clearRect(0, 0, canvas.width, canvas.height);
				context.drawImage(img, 0, 0);
				stickers.length = 0;
				for (const stickerData of snapshot.stickers) {
					const stickerImg = new Image();
					await new Promise((resolve) => {
						stickerImg.onload = resolve;
						stickerImg.onerror = resolve;
						stickerImg.src = stickerData.imgSrc;
					});
					stickers.push({
						img: stickerImg,
						imgSrc: stickerData.imgSrc,
						x: stickerData.x,
						y: stickerData.y,
						w: stickerData.w,
						h: stickerData.h,
						opacity: stickerData.opacity,
						rotation: stickerData.rotation,
						name: stickerData.name,
						selected: false
					});
				}
				if (drawCallback) drawCallback();
			}
			let domRoot = document;
			/**
			* Set the root element for DOM lookups (e.g. ShadowRoot)
			* @param {Node} root 
			*/
			/**
			* Update undo/redo button states
			*/
			function updateButtons() {
				if (!domRoot || !domRoot.getElementById) return;
				const undoBtn = domRoot.getElementById("btn-undo");
				const redoBtn = domRoot.getElementById("btn-redo");
				if (undoBtn) {
					undoBtn.disabled = undoStack.length === 0;
					undoBtn.style.opacity = undoStack.length === 0 ? "0.5" : "1";
					undoBtn.style.cursor = undoStack.length === 0 ? "not-allowed" : "pointer";
				}
				if (redoBtn) {
					redoBtn.disabled = redoStack.length === 0;
					redoBtn.style.opacity = redoStack.length === 0 ? "0.5" : "1";
					redoBtn.style.cursor = redoStack.length === 0 ? "not-allowed" : "pointer";
				}
			}
			/**
			* Clear all history
			*/
			function clear() {
				undoStack = [];
				redoStack = [];
				updateButtons();
				console.log("🗑️ Undo/Redo history cleared");
			}
			/**
			* Get history info
			* @returns {Object} History information
			*/
			function getInfo() {
				return {
					undoStackSize: undoStack.length,
					redoStackSize: redoStack.length,
					maxHistory: MAX_HISTORY,
					canUndo: undoStack.length > 0,
					canRedo: redoStack.length > 0
				};
			}
			/**
			* Check if currently restoring (to prevent loops)
			* @returns {boolean}
			*/
			function isRestoringState() {
				return isRestoring;
			}
			return {
				saveState,
				undo,
				redo,
				clear,
				getInfo,
				isRestoringState,
				updateButtons
			};
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = UndoManager;
		else if (typeof window !== "undefined") window.undoManager = UndoManager;
	}));
	//#endregion
	//#region common/editor-tools.js
	var require_editor_tools = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var EditorTools = (() => {
			let isDrawing = false;
			let lastX = 0;
			let lastY = 0;
			let cropSelection = null;
			const drawSettings = {
				brushSize: 5,
				color: "#000000",
				opacity: 1,
				hardness: .8
			};
			const textSettings = {
				font: "Arial",
				size: 32,
				color: "#000000",
				bold: false,
				italic: false,
				rotation: 0
			};
			/**
			* Crop Tool - Allows user to select and crop area
			*/
			const CropTool = {
				name: "crop",
				/**
				* Initialize crop tool with aspect ratio options
				* @param {HTMLCanvasElement} canvas
				* @param {string} aspectRatio - '1:1', '16:9', '4:5', 'custom'
				*/
				init(canvas, aspectRatio = "custom") {
					console.log("🔲 Crop tool initialized:", aspectRatio);
					cropSelection = {
						x: canvas.width * .1,
						y: canvas.height * .1,
						width: canvas.width * .8,
						height: canvas.height * .8,
						aspectRatio
					};
					if (aspectRatio !== "custom") {
						const ratio = this.getAspectRatioValue(aspectRatio);
						cropSelection.height = cropSelection.width / ratio;
						if (cropSelection.height > canvas.height * .8) {
							cropSelection.height = canvas.height * .8;
							cropSelection.width = cropSelection.height * ratio;
						}
					}
					return cropSelection;
				},
				getAspectRatioValue(aspectRatio) {
					return {
						"1:1": 1,
						"16:9": 16 / 9,
						"4:5": 4 / 5,
						"9:16": 9 / 16,
						"5:4": 5 / 4
					}[aspectRatio] || null;
				},
				/**
				* Draw crop overlay
				* @param {CanvasRenderingContext2D} ctx
				*/
				drawOverlay(ctx) {
					if (!cropSelection) return;
					const canvas = ctx.canvas;
					ctx.save();
					ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
					ctx.fillRect(0, 0, canvas.width, cropSelection.y);
					ctx.fillRect(0, cropSelection.y, cropSelection.x, cropSelection.height);
					ctx.fillRect(cropSelection.x + cropSelection.width, cropSelection.y, canvas.width - cropSelection.x - cropSelection.width, cropSelection.height);
					ctx.fillRect(0, cropSelection.y + cropSelection.height, canvas.width, canvas.height - cropSelection.y - cropSelection.height);
					ctx.strokeStyle = "#00b3ff";
					ctx.lineWidth = 2;
					ctx.setLineDash([6, 4]);
					ctx.strokeRect(cropSelection.x, cropSelection.y, cropSelection.width, cropSelection.height);
					ctx.setLineDash([]);
					const handleSize = 10;
					ctx.fillStyle = "#00b3ff";
					ctx.fillRect(cropSelection.x - handleSize / 2, cropSelection.y - handleSize / 2, handleSize, handleSize);
					ctx.fillRect(cropSelection.x + cropSelection.width - handleSize / 2, cropSelection.y - handleSize / 2, handleSize, handleSize);
					ctx.fillRect(cropSelection.x - handleSize / 2, cropSelection.y + cropSelection.height - handleSize / 2, handleSize, handleSize);
					ctx.fillRect(cropSelection.x + cropSelection.width - handleSize / 2, cropSelection.y + cropSelection.height - handleSize / 2, handleSize, handleSize);
					ctx.restore();
				},
				/**
				* Apply crop
				* @param {HTMLCanvasElement} canvas
				* @param {Image} baseImg
				* @returns {Image} Cropped image
				*/
				async apply(canvas, baseImg) {
					if (!cropSelection) return baseImg;
					const tempCanvas = document.createElement("canvas");
					const tempCtx = tempCanvas.getContext("2d");
					const scaleX = baseImg.width / canvas.width;
					const scaleY = baseImg.height / canvas.height;
					const sourceX = cropSelection.x * scaleX;
					const sourceY = cropSelection.y * scaleY;
					const sourceWidth = cropSelection.width * scaleX;
					const sourceHeight = cropSelection.height * scaleY;
					tempCanvas.width = sourceWidth;
					tempCanvas.height = sourceHeight;
					tempCtx.drawImage(baseImg, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight);
					const croppedImg = new Image();
					await new Promise((resolve) => {
						croppedImg.onload = resolve;
						croppedImg.src = tempCanvas.toDataURL();
					});
					cropSelection = null;
					return croppedImg;
				}
			};
			/**
			* Rotate & Flip Tool
			*/
			const RotateTool = {
				name: "rotate",
				/**
				* Rotate image by degrees
				* @param {HTMLCanvasElement} canvas
				* @param {Image} baseImg
				* @param {number} degrees - 90, 180, 270, or custom
				* @returns {Image} Rotated image
				*/
				async rotate(canvas, baseImg, degrees) {
					const tempCanvas = document.createElement("canvas");
					const tempCtx = tempCanvas.getContext("2d");
					const radians = degrees * Math.PI / 180;
					if (degrees === 90 || degrees === 270) {
						tempCanvas.width = baseImg.height;
						tempCanvas.height = baseImg.width;
					} else {
						tempCanvas.width = baseImg.width;
						tempCanvas.height = baseImg.height;
					}
					tempCtx.translate(tempCanvas.width / 2, tempCanvas.height / 2);
					tempCtx.rotate(radians);
					tempCtx.drawImage(baseImg, -baseImg.width / 2, -baseImg.height / 2);
					const rotatedImg = new Image();
					await new Promise((resolve) => {
						rotatedImg.onload = resolve;
						rotatedImg.src = tempCanvas.toDataURL();
					});
					return rotatedImg;
				},
				/**
				* Flip image horizontally
				*/
				async flipHorizontal(canvas, baseImg) {
					const tempCanvas = document.createElement("canvas");
					const tempCtx = tempCanvas.getContext("2d");
					tempCanvas.width = baseImg.width;
					tempCanvas.height = baseImg.height;
					tempCtx.translate(tempCanvas.width, 0);
					tempCtx.scale(-1, 1);
					tempCtx.drawImage(baseImg, 0, 0);
					const flippedImg = new Image();
					await new Promise((resolve) => {
						flippedImg.onload = resolve;
						flippedImg.src = tempCanvas.toDataURL();
					});
					return flippedImg;
				},
				/**
				* Flip image vertically
				*/
				async flipVertical(canvas, baseImg) {
					const tempCanvas = document.createElement("canvas");
					const tempCtx = tempCanvas.getContext("2d");
					tempCanvas.width = baseImg.width;
					tempCanvas.height = baseImg.height;
					tempCtx.translate(0, tempCanvas.height);
					tempCtx.scale(1, -1);
					tempCtx.drawImage(baseImg, 0, 0);
					const flippedImg = new Image();
					await new Promise((resolve) => {
						flippedImg.onload = resolve;
						flippedImg.src = tempCanvas.toDataURL();
					});
					return flippedImg;
				}
			};
			/**
			* Draw/Brush Tool
			*/
			const DrawTool = {
				name: "draw",
				init(settings = {}) {
					Object.assign(drawSettings, settings);
				},
				startDrawing(ctx, x, y) {
					isDrawing = true;
					lastX = x;
					lastY = y;
				},
				draw(ctx, x, y) {
					if (!isDrawing) return;
					ctx.save();
					ctx.strokeStyle = drawSettings.color;
					ctx.lineWidth = drawSettings.brushSize;
					ctx.lineCap = "round";
					ctx.lineJoin = "round";
					ctx.globalAlpha = drawSettings.opacity;
					ctx.beginPath();
					ctx.moveTo(lastX, lastY);
					ctx.lineTo(x, y);
					ctx.stroke();
					ctx.restore();
					lastX = x;
					lastY = y;
				},
				stopDrawing() {
					isDrawing = false;
				}
			};
			/**
			* Eraser Tool
			*/
			const EraserTool = {
				name: "eraser",
				size: 20,
				init(size = 20) {
					this.size = size;
				},
				startErasing(ctx, x, y) {
					isDrawing = true;
					lastX = x;
					lastY = y;
				},
				erase(ctx, x, y) {
					if (!isDrawing) return;
					ctx.save();
					ctx.globalCompositeOperation = "destination-out";
					ctx.strokeStyle = "rgba(0,0,0,1)";
					ctx.lineWidth = this.size;
					ctx.lineCap = "round";
					ctx.lineJoin = "round";
					ctx.beginPath();
					ctx.moveTo(lastX, lastY);
					ctx.lineTo(x, y);
					ctx.stroke();
					ctx.restore();
					lastX = x;
					lastY = y;
				},
				stopErasing() {
					isDrawing = false;
				}
			};
			/**
			* Text Tool
			*/
			const TextTool = {
				name: "text",
				init(settings = {}) {
					Object.assign(textSettings, settings);
				},
				/**
				* Add text to canvas
				* @param {CanvasRenderingContext2D} ctx
				* @param {string} text
				* @param {number} x
				* @param {number} y
				*/
				addText(ctx, text, x, y) {
					ctx.save();
					let fontStyle = "";
					if (textSettings.italic) fontStyle += "italic ";
					if (textSettings.bold) fontStyle += "bold ";
					ctx.font = `${fontStyle}${textSettings.size}px ${textSettings.font}`;
					ctx.fillStyle = textSettings.color;
					ctx.textAlign = "center";
					ctx.textBaseline = "middle";
					if (textSettings.rotation !== 0) {
						ctx.translate(x, y);
						ctx.rotate(textSettings.rotation * Math.PI / 180);
						ctx.fillText(text, 0, 0);
					} else ctx.fillText(text, x, y);
					ctx.restore();
				}
			};
			/**
			* Shapes Tool
			*/
			const ShapesTool = {
				name: "shapes",
				/**
				* Draw rectangle
				*/
				drawRectangle(ctx, x, y, width, height, color, filled = false) {
					ctx.save();
					ctx.strokeStyle = color;
					ctx.fillStyle = color;
					ctx.lineWidth = 3;
					if (filled) ctx.fillRect(x, y, width, height);
					else ctx.strokeRect(x, y, width, height);
					ctx.restore();
				},
				/**
				* Draw circle
				*/
				drawCircle(ctx, x, y, radius, color, filled = false) {
					ctx.save();
					ctx.strokeStyle = color;
					ctx.fillStyle = color;
					ctx.lineWidth = 3;
					ctx.beginPath();
					ctx.arc(x, y, radius, 0, 2 * Math.PI);
					if (filled) ctx.fill();
					else ctx.stroke();
					ctx.restore();
				},
				/**
				* Draw arrow
				*/
				drawArrow(ctx, fromX, fromY, toX, toY, color) {
					const headlen = 15;
					const angle = Math.atan2(toY - fromY, toX - fromX);
					ctx.save();
					ctx.strokeStyle = color;
					ctx.fillStyle = color;
					ctx.lineWidth = 3;
					ctx.beginPath();
					ctx.moveTo(fromX, fromY);
					ctx.lineTo(toX, toY);
					ctx.stroke();
					ctx.beginPath();
					ctx.moveTo(toX, toY);
					ctx.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
					ctx.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
					ctx.closePath();
					ctx.fill();
					ctx.restore();
				}
			};
			/**
			* Filters Tool
			*/
			const FiltersTool = {
				name: "filters",
				/**
				* Apply brightness filter
				*/
				brightness(ctx, canvas, value) {
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					for (let i = 0; i < data.length; i += 4) {
						data[i] = Math.min(255, Math.max(0, data[i] + value));
						data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + value));
						data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + value));
					}
					ctx.putImageData(imgData, 0, 0);
				},
				/**
				* Apply contrast filter
				*/
				contrast(ctx, canvas, value) {
					const factor = 259 * (value + 255) / (255 * (259 - value));
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					for (let i = 0; i < data.length; i += 4) {
						data[i] = Math.min(255, Math.max(0, factor * (data[i] - 128) + 128));
						data[i + 1] = Math.min(255, Math.max(0, factor * (data[i + 1] - 128) + 128));
						data[i + 2] = Math.min(255, Math.max(0, factor * (data[i + 2] - 128) + 128));
					}
					ctx.putImageData(imgData, 0, 0);
				},
				/**
				* Apply saturation filter
				*/
				saturation(ctx, canvas, value) {
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					for (let i = 0; i < data.length; i += 4) {
						const gray = .2989 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
						data[i] = Math.min(255, Math.max(0, gray + value * (data[i] - gray)));
						data[i + 1] = Math.min(255, Math.max(0, gray + value * (data[i + 1] - gray)));
						data[i + 2] = Math.min(255, Math.max(0, gray + value * (data[i + 2] - gray)));
					}
					ctx.putImageData(imgData, 0, 0);
				},
				/**
				* Apply grayscale filter
				*/
				grayscale(ctx, canvas) {
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					for (let i = 0; i < data.length; i += 4) {
						const gray = .2989 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
						data[i] = gray;
						data[i + 1] = gray;
						data[i + 2] = gray;
					}
					ctx.putImageData(imgData, 0, 0);
				},
				/**
				* Apply sepia filter
				*/
				sepia(ctx, canvas) {
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					for (let i = 0; i < data.length; i += 4) {
						const r = data[i];
						const g = data[i + 1];
						const b = data[i + 2];
						data[i] = Math.min(255, r * .393 + g * .769 + b * .189);
						data[i + 1] = Math.min(255, r * .349 + g * .686 + b * .168);
						data[i + 2] = Math.min(255, r * .272 + g * .534 + b * .131);
					}
					ctx.putImageData(imgData, 0, 0);
				}
			};
			/**
			* Export Tool
			*/
			const ExportTool = {
				name: "export",
				/**
				* Export canvas as data URL
				* @param {HTMLCanvasElement} canvas
				* @param {string} format - 'png', 'jpeg', 'webp'
				* @param {number} quality - 0.0 to 1.0 for lossy formats
				* @returns {string} Data URL
				*/
				toDataURL(canvas, format = "png", quality = .95) {
					const mimeType = `image/${format}`;
					if (format === "png") return canvas.toDataURL(mimeType);
					else return canvas.toDataURL(mimeType, quality);
				},
				/**
				* Download canvas as file
				* @param {HTMLCanvasElement} canvas
				* @param {string} filename
				* @param {string} format
				* @param {number} quality
				*/
				download(canvas, filename, format = "png", quality = .95) {
					const dataURL = this.toDataURL(canvas, format, quality);
					const link = document.createElement("a");
					link.download = `${filename}.${format}`;
					link.href = dataURL;
					link.click();
				},
				/**
				* Copy canvas to clipboard
				* @param {HTMLCanvasElement} canvas
				* @returns {Promise<boolean>}
				*/
				async copyToClipboard(canvas) {
					try {
						const blob = await new Promise((resolve) => canvas.toBlob(resolve));
						await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
						return true;
					} catch (error) {
						console.error("Copy to clipboard failed:", error);
						return false;
					}
				}
			};
			/**
			* Blur & Sharpen Tool
			*/
			const BlurSharpenTool = {
				name: "blur-sharpen",
				/**
				* Apply Gaussian blur
				* @param {CanvasRenderingContext2D} ctx
				* @param {HTMLCanvasElement} canvas
				* @param {number} radius - Blur radius (0-20)
				*/
				blur(ctx, canvas, radius) {
					if (radius <= 0) return;
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					const width = canvas.width;
					const height = canvas.height;
					const iterations = Math.ceil(radius / 2);
					for (let iter = 0; iter < iterations; iter++) {
						for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
							let r = 0, g = 0, b = 0, a = 0, count = 0;
							const blurRadius = Math.min(radius, Math.min(x, width - x - 1));
							for (let dx = -blurRadius; dx <= blurRadius; dx++) {
								const idx = (y * width + (x + dx)) * 4;
								r += data[idx];
								g += data[idx + 1];
								b += data[idx + 2];
								a += data[idx + 3];
								count++;
							}
							const idx = (y * width + x) * 4;
							data[idx] = r / count;
							data[idx + 1] = g / count;
							data[idx + 2] = b / count;
							data[idx + 3] = a / count;
						}
						for (let x = 0; x < width; x++) for (let y = 0; y < height; y++) {
							let r = 0, g = 0, b = 0, a = 0, count = 0;
							const blurRadius = Math.min(radius, Math.min(y, height - y - 1));
							for (let dy = -blurRadius; dy <= blurRadius; dy++) {
								const idx = ((y + dy) * width + x) * 4;
								r += data[idx];
								g += data[idx + 1];
								b += data[idx + 2];
								a += data[idx + 3];
								count++;
							}
							const idx = (y * width + x) * 4;
							data[idx] = r / count;
							data[idx + 1] = g / count;
							data[idx + 2] = b / count;
							data[idx + 3] = a / count;
						}
					}
					ctx.putImageData(imgData, 0, 0);
				},
				/**
				* Apply sharpen filter
				* @param {CanvasRenderingContext2D} ctx
				* @param {HTMLCanvasElement} canvas
				* @param {number} strength - Sharpen strength (0-100)
				*/
				sharpen(ctx, canvas, strength) {
					if (strength <= 0) return;
					const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
					const data = imgData.data;
					const width = canvas.width;
					const height = canvas.height;
					const factor = strength / 100;
					const kernel = [
						0,
						-factor,
						0,
						-factor,
						1 + 4 * factor,
						-factor,
						0,
						-factor,
						0
					];
					const tempData = new Uint8ClampedArray(data);
					for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
						let r = 0, g = 0, b = 0;
						for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
							const idx = ((y + ky) * width + (x + kx)) * 4;
							const weight = kernel[(ky + 1) * 3 + (kx + 1)];
							r += tempData[idx] * weight;
							g += tempData[idx + 1] * weight;
							b += tempData[idx + 2] * weight;
						}
						const idx = (y * width + x) * 4;
						data[idx] = Math.min(255, Math.max(0, r));
						data[idx + 1] = Math.min(255, Math.max(0, g));
						data[idx + 2] = Math.min(255, Math.max(0, b));
					}
					ctx.putImageData(imgData, 0, 0);
				}
			};
			return {
				CropTool,
				RotateTool,
				DrawTool,
				EraserTool,
				TextTool,
				ShapesTool,
				FiltersTool,
				BlurSharpenTool,
				ColorAdjustTool: {
					name: "color-adjust",
					/**
					* Adjust HSL (Hue, Saturation, Lightness)
					* @param {CanvasRenderingContext2D} ctx
					* @param {HTMLCanvasElement} canvas
					* @param {number} hue - Hue shift (-180 to 180)
					* @param {number} saturation - Saturation adjustment (-100 to 100)
					* @param {number} lightness - Lightness adjustment (-100 to 100)
					*/
					adjustHSL(ctx, canvas, hue, saturation, lightness) {
						const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
						const data = imgData.data;
						const satFactor = (saturation + 100) / 100;
						const lightFactor = lightness / 100;
						for (let i = 0; i < data.length; i += 4) {
							let r = data[i] / 255;
							let g = data[i + 1] / 255;
							let b = data[i + 2] / 255;
							const max = Math.max(r, g, b);
							const min = Math.min(r, g, b);
							let h, s, l = (max + min) / 2;
							if (max === min) h = s = 0;
							else {
								const chroma = max - min;
								s = l > .5 ? chroma / (2 - max - min) : chroma / (max + min);
								switch (max) {
									case r:
										h = ((g - b) / chroma + (g < b ? 6 : 0)) / 6;
										break;
									case g:
										h = ((b - r) / chroma + 2) / 6;
										break;
									case b:
										h = ((r - g) / chroma + 4) / 6;
										break;
								}
							}
							h = (h + hue / 360) % 1;
							s = Math.min(1, Math.max(0, s * satFactor));
							l = Math.min(1, Math.max(0, l + lightFactor));
							if (s === 0) r = g = b = l;
							else {
								const hue2rgb = (p, q, t) => {
									if (t < 0) t += 1;
									if (t > 1) t -= 1;
									if (t < 1 / 6) return p + (q - p) * 6 * t;
									if (t < 1 / 2) return q;
									if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
									return p;
								};
								const q = l < .5 ? l * (1 + s) : l + s - l * s;
								const p = 2 * l - q;
								r = hue2rgb(p, q, h + 1 / 3);
								g = hue2rgb(p, q, h);
								b = hue2rgb(p, q, h - 1 / 3);
							}
							data[i] = Math.round(r * 255);
							data[i + 1] = Math.round(g * 255);
							data[i + 2] = Math.round(b * 255);
						}
						ctx.putImageData(imgData, 0, 0);
					},
					/**
					* Adjust color temperature
					* @param {CanvasRenderingContext2D} ctx
					* @param {HTMLCanvasElement} canvas
					* @param {number} temperature - Temperature in Kelvin (2000-8000, 5500 is neutral)
					*/
					adjustTemperature(ctx, canvas, temperature) {
						const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
						const data = imgData.data;
						const temp = temperature / 100;
						let r, g, b;
						if (temp <= 66) {
							r = 255;
							g = temp;
							g = 99.4708025861 * Math.log(g) - 161.1195681661;
							if (temp < 19) b = 0;
							else {
								b = temp - 10;
								b = 138.5177312231 * Math.log(b) - 305.0447927307;
							}
						} else {
							r = temp - 60;
							r = 329.698727446 * Math.pow(r, -.1332047592);
							g = temp - 60;
							g = 288.1221695283 * Math.pow(g, -.0755148492);
							b = 255;
						}
						r = Math.min(255, Math.max(0, r));
						g = Math.min(255, Math.max(0, g));
						b = Math.min(255, Math.max(0, b));
						const rFactor = r / 255;
						const gFactor = g / 255;
						const bFactor = b / 255;
						for (let i = 0; i < data.length; i += 4) {
							data[i] = Math.min(255, data[i] * rFactor);
							data[i + 1] = Math.min(255, data[i + 1] * gFactor);
							data[i + 2] = Math.min(255, data[i + 2] * bFactor);
						}
						ctx.putImageData(imgData, 0, 0);
					},
					/**
					* Adjust color balance (RGB channels)
					* @param {CanvasRenderingContext2D} ctx
					* @param {HTMLCanvasElement} canvas
					* @param {number} red - Red adjustment (-100 to 100)
					* @param {number} green - Green adjustment (-100 to 100)
					* @param {number} blue - Blue adjustment (-100 to 100)
					*/
					adjustColorBalance(ctx, canvas, red, green, blue) {
						const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
						const data = imgData.data;
						const rFactor = (red + 100) / 100;
						const gFactor = (green + 100) / 100;
						const bFactor = (blue + 100) / 100;
						for (let i = 0; i < data.length; i += 4) {
							data[i] = Math.min(255, Math.max(0, data[i] * rFactor));
							data[i + 1] = Math.min(255, Math.max(0, data[i + 1] * gFactor));
							data[i + 2] = Math.min(255, Math.max(0, data[i + 2] * bFactor));
						}
						ctx.putImageData(imgData, 0, 0);
					}
				},
				AdvancedFiltersTool: {
					name: "advanced-filters",
					/**
					* Apply vignette effect
					* @param {CanvasRenderingContext2D} ctx
					* @param {HTMLCanvasElement} canvas
					* @param {number} intensity - Vignette intensity (0-100)
					*/
					vignette(ctx, canvas, intensity) {
						const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
						const data = imgData.data;
						const width = canvas.width;
						const height = canvas.height;
						const centerX = width / 2;
						const centerY = height / 2;
						const maxDist = Math.sqrt(centerX * centerX + centerY * centerY);
						const factor = intensity / 100;
						for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
							const vignette = 1 - Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2) / maxDist * factor;
							const idx = (y * width + x) * 4;
							data[idx] = Math.max(0, Math.min(255, data[idx] * vignette));
							data[idx + 1] = Math.max(0, Math.min(255, data[idx + 1] * vignette));
							data[idx + 2] = Math.max(0, Math.min(255, data[idx + 2] * vignette));
						}
						ctx.putImageData(imgData, 0, 0);
					},
					/**
					* Apply noise reduction (simple blur-based)
					* @param {CanvasRenderingContext2D} ctx
					* @param {HTMLCanvasElement} canvas
					* @param {number} strength - Noise reduction strength (0-100)
					*/
					noiseReduction(ctx, canvas, strength) {
						if (strength <= 0) return;
						BlurSharpenTool.blur(ctx, canvas, strength / 10);
					}
				},
				ExportTool
			};
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = EditorTools;
		else if (typeof window !== "undefined") window.editorTools = EditorTools;
	}));
	//#endregion
	//#region common/image-renderer.js
	var require_image_renderer = /* @__PURE__ */ __commonJSMin(((exports, module) => {
		var ImageRenderer = (() => {
			"use strict";
			const CONFIG = {
				BATCH_SIZE: 2,
				BATCH_DELAY: 50,
				STAGGER_DELAY: 80,
				FADE_DURATION: 300,
				SKELETON_MIN_TIME: 150,
				INTERSECTION_THRESHOLD: .1,
				INTERSECTION_MARGIN: "50px"
			};
			const PERFORMANCE_STYLES = `
    /* Base container - uses contain for paint isolation */
    .ss-gallery-container {
      contain: layout style;
    }

    /* Skeleton placeholder */
    .ss-image-skeleton {
      position: relative;
      width: 140px;
      height: 120px;
      background: #f0f4f8;
      border-radius: 6px;
      overflow: hidden;
      flex-shrink: 0;
      margin: 5px;
      display: inline-block;
      vertical-align: top;
      border: 1px solid #dbe4ee;
    }

    /* Image container */
    .ss-image-item {
      position: relative;
      display: inline-block;
      margin: 5px;
      vertical-align: top;
      border-radius: 6px;
      overflow: hidden;
      opacity: 1;
      transform: none;
      contain: layout paint style;
    }

    .ss-image-item.ss-visible {
      opacity: 1;
      transform: none;
    }

    .ss-image-item.ss-instant {
      opacity: 1;
      transform: none;
    }

    /* Image element */
    .ss-image-item img {
      display: block;
      width: 140px;
      height: 100px;
      object-fit: contain;
      background: #fafafa;
      border-radius: 4px;
    }

    /* Overlay elements */
    .ss-image-overlay {
      position: absolute;
      inset: 0;
      opacity: 1;
      pointer-events: auto;
    }

    /* Button overlays */
    .ss-overlay-btn {
      position: absolute;
      width: 24px;
      height: 24px;
      background: rgba(0, 0, 0, 0.7);
      color: #fff;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: bold;
    }

    .ss-overlay-btn:hover {
      background: rgba(0, 0, 0, 0.9);
    }

    .ss-overlay-btn.ss-delete {
      top: 5px;
      right: 5px;
      background: rgba(239, 68, 68, 0.9);
    }

    .ss-overlay-btn.ss-delete:hover {
      background: rgba(220, 38, 38, 1);
    }

    .ss-overlay-btn.ss-edit {
      top: 5px;
      left: 5px;
    }

    /* Metadata overlay */
    .ss-image-meta {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      background: rgba(0, 0, 0, 0.75);
      color: #fff;
      padding: 4px 6px;
      font-size: 10px;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Loading state indicator */
    .ss-gallery-loading {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      color: #64748b;
      font-size: 13px;
    }

    .ss-gallery-loading::before {
      content: '•';
      width: auto;
      height: auto;
      border: 0;
      margin-right: 8px;
    }
  `;
			let stylesInjected = false;
			function injectStyles() {
				if (stylesInjected) return;
				if (document.getElementById("ss-perf-image-styles")) {
					stylesInjected = true;
					return;
				}
				const styleEl = document.createElement("style");
				styleEl.id = "ss-perf-image-styles";
				styleEl.textContent = PERFORMANCE_STYLES;
				document.head.appendChild(styleEl);
				stylesInjected = true;
			}
			let observer = null;
			function getIntersectionObserver() {
				if (observer) return observer;
				observer = new IntersectionObserver((entries) => {
					entries.forEach((entry) => {
						if (entry.isIntersecting) {
							const el = entry.target;
							requestAnimationFrame(() => {
								el.classList.add("ss-visible");
							});
							observer.unobserve(el);
						}
					});
				}, {
					threshold: CONFIG.INTERSECTION_THRESHOLD,
					rootMargin: CONFIG.INTERSECTION_MARGIN
				});
				return observer;
			}
			function createSkeletons(container, count) {
				const fragment = document.createDocumentFragment();
				const skeletons = [];
				for (let i = 0; i < count; i++) {
					const skeleton = document.createElement("div");
					skeleton.className = "ss-image-skeleton";
					skeleton.dataset.index = i;
					fragment.appendChild(skeleton);
					skeletons.push(skeleton);
				}
				container.appendChild(fragment);
				return skeletons;
			}
			function createImageItem(imageUrl, index, options = {}) {
				const { onDelete, onEdit, metadata } = options;
				const container = document.createElement("div");
				container.className = "ss-image-item product-image-container scifi-image-container";
				container.dataset.imageIndex = index;
				const img = document.createElement("img");
				img.src = imageUrl;
				img.alt = `Product image ${index + 1}`;
				img.title = `Product Image ${index + 1}`;
				img.loading = "lazy";
				img.decoding = "async";
				img.className = "product-image-1600";
				container.appendChild(img);
				const overlay = document.createElement("div");
				overlay.className = "ss-image-overlay";
				if (onDelete) {
					const deleteBtn = document.createElement("button");
					deleteBtn.className = "ss-overlay-btn ss-delete image-delete-btn";
					deleteBtn.innerHTML = "×";
					deleteBtn.addEventListener("click", (e) => {
						e.stopPropagation();
						onDelete(index, container, imageUrl);
					});
					overlay.appendChild(deleteBtn);
				}
				if (onEdit) {
					const editBtn = document.createElement("button");
					editBtn.className = "ss-overlay-btn ss-edit image-edit-btn";
					editBtn.textContent = "✎";
					editBtn.addEventListener("click", (e) => {
						e.stopPropagation();
						onEdit(index, imageUrl);
					});
					overlay.appendChild(editBtn);
				}
				container.appendChild(overlay);
				if (metadata !== false) {
					const meta = document.createElement("div");
					meta.className = "ss-image-meta product-image-metadata";
					meta.textContent = metadata || `Image ${index + 1} | 1600x1600`;
					container.appendChild(meta);
				}
				return container;
			}
			async function renderProgressively(container, items, createItemFn, options = {}) {
				const { batchSize = CONFIG.BATCH_SIZE, batchDelay = CONFIG.BATCH_DELAY, staggerDelay = CONFIG.STAGGER_DELAY, showSkeletons = true, onProgress, onComplete } = options;
				injectStyles();
				container.classList.add("ss-gallery-container");
				let skeletons = [];
				if (showSkeletons && items.length > 0) skeletons = createSkeletons(container, Math.min(items.length, 8));
				const io = getIntersectionObserver();
				let rendered = 0;
				for (let batchStart = 0; batchStart < items.length; batchStart += batchSize) {
					const batchEnd = Math.min(batchStart + batchSize, items.length);
					const batchItems = items.slice(batchStart, batchEnd);
					if (batchStart > 0) await new Promise((resolve) => {
						requestAnimationFrame(() => {
							setTimeout(resolve, batchDelay);
						});
					});
					const fragment = document.createDocumentFragment();
					for (let i = 0; i < batchItems.length; i++) {
						const globalIndex = batchStart + i;
						const item = batchItems[i];
						let element;
						try {
							element = await createItemFn(item, globalIndex);
						} catch (err) {
							console.error(`[ImageRenderer] Failed to create item ${globalIndex}:`, err);
							continue;
						}
						if (!element) continue;
						element.style.setProperty("--stagger-delay", `${i * staggerDelay}ms`);
						fragment.appendChild(element);
						if (skeletons[globalIndex]) skeletons[globalIndex].remove();
						rendered++;
					}
					container.appendChild(fragment);
					container.querySelectorAll(".ss-image-item:not(.ss-visible):not(.ss-observed)").forEach((el) => {
						el.classList.add("ss-observed");
						io.observe(el);
					});
					if (onProgress) onProgress(rendered, items.length);
				}
				skeletons.forEach((s) => s.remove());
				if (onComplete) onComplete(rendered);
				return rendered;
			}
			function displayImagesSimple(container, images, options = {}) {
				if (!container) return;
				injectStyles();
				if (!images || images.length === 0) {
					container.innerHTML = "<div class=\"gallery-empty\"><span>No images available</span></div>";
					return;
				}
				container.innerHTML = "";
				container.classList.add("ss-gallery-container");
				const io = getIntersectionObserver();
				const fragment = document.createDocumentFragment();
				images.forEach((url, index) => {
					const item = document.createElement("div");
					item.className = "ss-image-item gallery-item";
					item.style.setProperty("--stagger-delay", `${index * 50}ms`);
					const img = document.createElement("img");
					img.src = url;
					img.alt = `Product image ${index + 1}`;
					img.loading = "lazy";
					img.decoding = "async";
					item.appendChild(img);
					fragment.appendChild(item);
				});
				container.appendChild(fragment);
				requestAnimationFrame(() => {
					container.querySelectorAll(".ss-image-item").forEach((el) => {
						io.observe(el);
					});
				});
			}
			async function renderProcessedImages(galleryContainer, allImages, options = {}) {
				const { processImage, onDelete, onEdit, getMetadata, onProgress, onComplete, batchSize = CONFIG.BATCH_SIZE } = options;
				if (!galleryContainer) return 0;
				injectStyles();
				galleryContainer.classList.add("ss-gallery-container");
				const loadingIndicator = galleryContainer.querySelector("#image-loading-indicator, .scifi-loading-container");
				if (loadingIndicator) loadingIndicator.remove();
				const galleryEmpty = galleryContainer.querySelector(".gallery-empty");
				if (galleryEmpty) galleryEmpty.remove();
				if (!allImages || allImages.length === 0) {
					const placeholder = document.createElement("div");
					placeholder.className = "gallery-empty";
					placeholder.textContent = "No high-quality product images found.";
					placeholder.style.cssText = "padding:20px;text-align:center;color:#666;";
					galleryContainer.appendChild(placeholder);
					return 0;
				}
				console.log(`[ImageRenderer] Processing ${allImages.length} images progressively`);
				const skeletons = createSkeletons(galleryContainer, Math.min(allImages.length, 6));
				const io = getIntersectionObserver();
				let rendered = 0;
				let processingQueue = [...allImages.map((img, i) => ({
					img,
					index: i
				}))];
				while (processingQueue.length > 0) {
					const batch = processingQueue.splice(0, batchSize);
					const batchResults = await Promise.allSettled(batch.map(async ({ img, index }) => {
						const imageInfo = typeof img === "string" ? { url: img } : img;
						let processedUrl = imageInfo.url;
						if (processImage) try {
							processedUrl = await processImage(imageInfo.url, index);
						} catch (err) {
							console.warn(`[ImageRenderer] Process failed for image ${index}:`, err);
							processedUrl = imageInfo.url;
						}
						return {
							imageInfo,
							processedUrl,
							index
						};
					}));
					const fragment = document.createDocumentFragment();
					for (const result of batchResults) {
						if (result.status === "rejected") continue;
						const { imageInfo, processedUrl, index } = result.value;
						const element = createImageItem(processedUrl, index, {
							onDelete,
							onEdit,
							metadata: getMetadata ? getMetadata(imageInfo, index) : `Image ${index + 1} | 1600x1600`
						});
						element.style.setProperty("--stagger-delay", `${rendered % batchSize * CONFIG.STAGGER_DELAY}ms`);
						fragment.appendChild(element);
						if (skeletons[index]) skeletons[index].remove();
						rendered++;
					}
					galleryContainer.appendChild(fragment);
					requestAnimationFrame(() => {
						galleryContainer.querySelectorAll(".ss-image-item:not(.ss-observed)").forEach((el) => {
							el.classList.add("ss-observed");
							io.observe(el);
						});
					});
					if (onProgress) onProgress(rendered, allImages.length);
					if (processingQueue.length > 0) await new Promise((resolve) => {
						requestAnimationFrame(() => setTimeout(resolve, CONFIG.BATCH_DELAY));
					});
				}
				skeletons.forEach((s) => s.remove());
				console.log(`[ImageRenderer] Completed: ${rendered} images rendered`);
				if (onComplete) onComplete(rendered);
				return rendered;
			}
			return Object.freeze({
				injectStyles,
				createSkeletons,
				createImageItem,
				renderProgressively,
				displayImagesSimple,
				renderProcessedImages,
				CONFIG
			});
		})();
		if (typeof module !== "undefined" && module.exports) module.exports = ImageRenderer;
		if (typeof self !== "undefined") self.ImageRenderer = ImageRenderer;
		if (typeof window !== "undefined") window.ImageRenderer = ImageRenderer;
	}));
	require_performance();
	require_storage();
	require_ui();
	require_analytics();
	require_undo_manager();
	require_editor_tools();
	require_image_renderer();
	var CALCULATOR_DEFAULTS = {
		taxPercent: 9,
		trackingFee: .2,
		ebayFeePercent: 20,
		promoFeePercent: 10,
		desiredProfit: 0,
		paymentFixedFee: .3
	};
	function round1(value) {
		return Math.round(value * 10) / 10;
	}
	function round2(value) {
		return Math.round(value * 100) / 100;
	}
	function calculateSellingPrice$1(params) {
		const p = params || {};
		const sourcePrice = parseFloat(p.sourcePrice);
		if (isNaN(sourcePrice) || sourcePrice <= 0) return null;
		const { taxPercent = CALCULATOR_DEFAULTS.taxPercent, trackingFee = CALCULATOR_DEFAULTS.trackingFee, ebayFeePercent = CALCULATOR_DEFAULTS.ebayFeePercent, promoFeePercent = CALCULATOR_DEFAULTS.promoFeePercent, desiredProfit = CALCULATOR_DEFAULTS.desiredProfit, paymentFixedFee = CALCULATOR_DEFAULTS.paymentFixedFee } = p;
		const taxAmount = sourcePrice * (taxPercent / 100);
		const baseCost = sourcePrice + taxAmount + trackingFee + paymentFixedFee;
		const totalPercentage = (ebayFeePercent + promoFeePercent + desiredProfit) / 100;
		if (totalPercentage >= 1) return null;
		const finalPrice = baseCost / (1 - totalPercentage);
		const ebayFee = finalPrice * (ebayFeePercent / 100);
		const promoFee = finalPrice * (promoFeePercent / 100);
		const profitAmount = finalPrice * (desiredProfit / 100);
		const netProfit = finalPrice - sourcePrice - taxAmount - trackingFee - paymentFixedFee - ebayFee - promoFee;
		const roi = sourcePrice > 0 ? netProfit / sourcePrice * 100 : 0;
		const margin = finalPrice > 0 ? netProfit / finalPrice * 100 : 0;
		return {
			finalPrice: round2(finalPrice),
			breakdown: {
				sourcePrice: round2(sourcePrice),
				taxAmount: round2(taxAmount),
				trackingFee: round2(trackingFee),
				paymentFixedFee: round2(paymentFixedFee),
				ebayFee: round2(ebayFee),
				promoFee: round2(promoFee),
				profitAmount: round2(profitAmount),
				totalCost: round2(sourcePrice + taxAmount + trackingFee + paymentFixedFee + ebayFee + promoFee)
			},
			netProfit: round2(netProfit),
			roi: round1(roi),
			margin: round1(margin)
		};
	}
	if (typeof window !== "undefined") {
		window.calculateSellingPrice = calculateSellingPrice$1;
		window.CALCULATOR_DEFAULTS = CALCULATOR_DEFAULTS;
	}
	//#endregion
	//#region common/images/core/image-schema.js
	var ImageSource = Object.freeze({
		HYDRATION: "hydration",
		DYNAMIC_ATTR: "dynamic-attr",
		SCRIPT: "script",
		THUMBNAIL: "thumbnail",
		MODAL: "modal"
	});
	var ImageRole = Object.freeze({
		MAIN: "main",
		GALLERY: "gallery",
		VARIATION: "variation"
	});
	var SOURCE_CONFIDENCE = {
		[ImageSource.HYDRATION]: .95,
		[ImageSource.DYNAMIC_ATTR]: .85,
		[ImageSource.SCRIPT]: .75,
		[ImageSource.THUMBNAIL]: .6,
		[ImageSource.MODAL]: .4
	};
	function createExtractedImage({ id = "", url = "", variants = {}, source = ImageSource.THUMBNAIL, confidence = null, role = ImageRole.GALLERY, variantKey = null, width = 0, height = 0, alt = "Product Image" } = {}) {
		return {
			id,
			url,
			variants,
			source,
			confidence: confidence ?? SOURCE_CONFIDENCE[source] ?? .5,
			role,
			variantKey,
			width,
			height,
			alt
		};
	}
	function createProductImageResult(marketplace, productId, images) {
		return {
			marketplace,
			productId,
			images
		};
	}
	if (typeof window !== "undefined") window.SSImageSchema = {
		ImageSource,
		ImageRole,
		SOURCE_CONFIDENCE,
		createExtractedImage,
		createProductImageResult
	};
	var RULES = {
		amazon: {
			cdnDomains: [
				"m.media-amazon.com",
				"images-na.ssl-images-amazon.com",
				"images-eu.ssl-images-amazon.com",
				"images-fe.ssl-images-amazon.com"
			],
			normalize(url) {
				if (!url || typeof url !== "string") return url;
				const baseMatch = url.match(/^(https?:\/\/[^/]+\/images\/I\/[A-Za-z0-9._+%-]+?)\._[^.]*\.(jpg|jpeg|png|webp)$/i);
				if (baseMatch) return `${baseMatch[1]}._AC_SL3000_.${baseMatch[2]}`;
				let out = url.replace(/\._AC_S[XLYS]\d+_|\._AC_U[SXYL]\d+_|\._S[SXYL]\d+_|\._U[SXYL]\d+_|\._CR[\d,]+_|\._SL\d+_/gi, "._AC_SL3000_");
				if (!out.includes("_SL3000_") && !out.includes("._")) out = out.replace(/\.(jpg|jpeg|png|webp)$/i, "._AC_SL3000_.$1");
				return out;
			},
			baseId(url) {
				if (!url) return url;
				const m = url.match(/\/images\/I\/([A-Za-z0-9._+%-]+?)(?:\._|\.(?:jpg|jpeg|png|webp))/i);
				return m ? m[1] : url;
			}
		},
		walmart: {
			cdnDomains: ["i5.walmartimages.com", "i8.walmartimages.com"],
			normalize(url) {
				if (!url || typeof url !== "string") return url;
				let out = url;
				out = out.replace(/odnWidth=\d+/g, "odnWidth=1200");
				out = out.replace(/odnHeight=\d+/g, "odnHeight=1200");
				out = out.replace(/odnBg=[^&]+/g, "odnBg=ffffff");
				out = out.replace(/_\d{2,3}x\d{2,3}\./g, "_1200x1200.");
				out = out.replace(/\/\d{2,3}x\d{2,3}\//g, "/1200x1200/");
				out = out.replace(/w_\d+/g, "w_1200");
				out = out.replace(/h_\d+/g, "h_1200");
				return out;
			},
			baseId(url) {
				if (!url) return url;
				const m = url.match(/\/([A-Za-z0-9_-]{20,})\/?(?:\.[a-z]+)?(?:\?|$)/i);
				return m ? m[1] : url;
			}
		}
	};
	function normalizeImage(image, marketplace) {
		const rules = RULES[marketplace];
		if (!rules) return image;
		return {
			...image,
			url: rules.normalize(image.url),
			variants: Object.fromEntries(Object.entries(image.variants || {}).map(([k, v]) => [k, rules.normalize(v)]))
		};
	}
	function getBaseId(url, marketplace) {
		return RULES[marketplace]?.baseId(url) || url;
	}
	if (typeof window !== "undefined") window.SSImageNormalizer = {
		normalizeImage,
		getBaseId,
		RULES
	};
	//#endregion
	//#region common/images/core/image-deduper.js
	function dedup(images) {
		const map = /* @__PURE__ */ new Map();
		for (const img of images) {
			const key = img.id || img.url;
			if (!key) continue;
			const existing = map.get(key);
			if (!existing) map.set(key, {
				...img,
				variants: { ...img.variants }
			});
			else {
				const merged = existing.confidence >= img.confidence ? existing : { ...img };
				merged.variants = {
					...existing.variants,
					...img.variants
				};
				if (!merged.variantKey && (existing.variantKey || img.variantKey)) merged.variantKey = existing.variantKey || img.variantKey;
				map.set(key, merged);
			}
		}
		return Array.from(map.values());
	}
	function assignIds(images, marketplace) {
		const { getBaseId } = window.SSImageNormalizer || {};
		if (!getBaseId) return images;
		return images.map((img) => ({
			...img,
			id: img.id || getBaseId(img.url, marketplace) || img.url
		}));
	}
	if (typeof window !== "undefined") window.SSImageDeduper = {
		dedup,
		assignIds
	};
	//#endregion
	//#region common/images/core/image-validator.js
	var AMAZON_CDN = [
		"m.media-amazon.com",
		"images-na.ssl-images-amazon.com",
		"images-eu.ssl-images-amazon.com",
		"images-fe.ssl-images-amazon.com"
	];
	var WALMART_CDN = [
		"i5.walmartimages.com",
		"i8.walmartimages.com",
		"walmartimages.com"
	];
	var EXCLUDE_PATTERNS = [
		"sprite",
		"icon",
		"logo",
		"banner",
		"transparent-pixel",
		"badge",
		"button",
		"nav",
		"header",
		"footer",
		"review",
		"avatar",
		"profile",
		"spacer",
		"loading",
		"placeholder",
		"video",
		"play-button",
		"play_icon",
		"play-icon",
		"360",
		"spin",
		"rotate",
		"swatch",
		"prime",
		"shipping",
		"delivery",
		"cart",
		"wishlist",
		"watermark",
		"tracking"
	];
	var IMAGE_EXTS = [
		".jpg",
		".jpeg",
		".png",
		".webp"
	];
	function isKnownCdn(url, marketplace) {
		return (marketplace === "amazon" ? AMAZON_CDN : WALMART_CDN).some((d) => url.includes(d));
	}
	function hasImageExtension(url) {
		const lower = url.toLowerCase().split("?")[0];
		return IMAGE_EXTS.some((ext) => lower.endsWith(ext)) || lower.includes("walmartimages");
	}
	function hasExcludePattern(url) {
		const lower = url.toLowerCase();
		return EXCLUDE_PATTERNS.some((p) => lower.includes(p));
	}
	function validateCheap(image, marketplace) {
		const url = image.url;
		if (!url || url.length < 20) return false;
		if (hasExcludePattern(url)) return false;
		if (!isKnownCdn(url, marketplace) && !hasImageExtension(url)) return false;
		if (marketplace === "amazon" && !url.includes("/images/I/")) return false;
		return true;
	}
	async function validateWithHead(url) {
		try {
			const res = await fetch(url, { method: "HEAD" });
			const ct = res.headers.get("content-type") || "";
			const cl = parseInt(res.headers.get("content-length") || "0", 10);
			return ct.startsWith("image/") && cl > 1e4;
		} catch {
			return null;
		}
	}
	async function filter(images, marketplace, { headThreshold = 0, maxHead = 5 } = {}) {
		const valid = [];
		let headCount = 0;
		for (const img of images) {
			if (!validateCheap(img, marketplace)) continue;
			if (img.confidence < headThreshold && headCount < maxHead) {
				headCount++;
				if (await validateWithHead(img.url) === false) continue;
			}
			valid.push(img);
		}
		return valid;
	}
	if (typeof window !== "undefined") window.SSImageValidator = {
		filter,
		validateCheap,
		validateWithHead
	};
	//#endregion
	//#region common/images/core/image-cache.js
	var CACHE_KEY_PREFIX = "ss_img_cache_";
	var CACHE_TTL_MS = 1800 * 1e3;
	function cacheKey(marketplace, productId) {
		return `${CACHE_KEY_PREFIX}${marketplace}:${productId}`;
	}
	async function get(marketplace, productId) {
		const key = cacheKey(marketplace, productId);
		return new Promise((resolve) => {
			chrome.storage.local.get([key], (result) => {
				const entry = result[key];
				if (!entry) return resolve(null);
				if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
					chrome.storage.local.remove(key);
					return resolve(null);
				}
				resolve(entry);
			});
		});
	}
	async function set(marketplace, productId, images, processedImages = null) {
		const key = cacheKey(marketplace, productId);
		const entry = {
			marketplace,
			productId,
			images,
			processedImages,
			cachedAt: Date.now()
		};
		return new Promise((resolve) => {
			chrome.storage.local.set({ [key]: entry }, resolve);
		});
	}
	async function clear(marketplace, productId) {
		return new Promise((resolve) => {
			chrome.storage.local.remove(cacheKey(marketplace, productId), resolve);
		});
	}
	async function setProcessed(marketplace, productId, imageId, dataUrl) {
		const entry = await get(marketplace, productId);
		if (!entry) return;
		const processed = entry.processedImages || {};
		processed[imageId] = dataUrl;
		await set(marketplace, productId, entry.images, processed);
	}
	async function getProcessed(marketplace, productId, imageId) {
		return (await get(marketplace, productId))?.processedImages?.[imageId] || null;
	}
	if (typeof window !== "undefined") window.SSImageCache = {
		get,
		set,
		clear,
		setProcessed,
		getProcessed
	};
	//#endregion
	//#region common/images/core/extraction-engine.js
	var ExtractionEngine = class {
		constructor() {
			this._schema = window.SSImageSchema;
			this._normalizer = window.SSImageNormalizer;
			this._deduper = window.SSImageDeduper;
			this._validator = window.SSImageValidator;
		}
		async extract(adapter, options = {}) {
			const { minConfidentImages = 1, maxModalFallback = true } = options;
			const marketplace = adapter.marketplace;
			const rawImages = [];
			const tiers = [
				{
					name: "hydration",
					fn: () => adapter.getHydrationImages(),
					earlyStop: true
				},
				{
					name: "dynamic-attr",
					fn: () => adapter.getDynamicAttrImages(),
					earlyStop: true
				},
				{
					name: "script",
					fn: () => adapter.getScriptImages(),
					earlyStop: false
				},
				{
					name: "thumbnail",
					fn: () => adapter.getThumbnailImages(),
					earlyStop: false
				},
				{
					name: "modal",
					fn: () => maxModalFallback && adapter.getModalImages?.(),
					earlyStop: false
				}
			];
			for (const tier of tiers) {
				let results;
				try {
					results = await tier.fn();
				} catch (err) {
					console.warn(`[ExtractionEngine:${marketplace}] Tier "${tier.name}" error:`, err?.message);
					continue;
				}
				if (!results || !results.length) continue;
				rawImages.push(...results);
				if (tier.earlyStop) {
					if (rawImages.filter((img) => img.confidence >= .85).length >= minConfidentImages) break;
				}
			}
			try {
				const varImages = await adapter.getVariationImages?.();
				if (varImages?.length) rawImages.push(...varImages);
			} catch (err) {
				console.warn(`[ExtractionEngine:${marketplace}] Variation images error:`, err?.message);
			}
			const normalized = rawImages.map((img) => this._normalizer.normalizeImage(img, marketplace));
			const withIds = this._deduper.assignIds(normalized, marketplace);
			const deduped = this._deduper.dedup(withIds);
			const valid = await this._validator.filter(deduped, marketplace);
			valid.sort((a, b) => {
				if (a.role === "main" && b.role !== "main") return -1;
				if (b.role === "main" && a.role !== "main") return 1;
				return b.confidence - a.confidence;
			});
			console.log(`[ExtractionEngine:${marketplace}] ${valid.length} images extracted`);
			return valid;
		}
	};
	if (typeof window !== "undefined") window.SSExtractionEngine = ExtractionEngine;
	//#endregion
	//#region common/images/adapters/amazon.image-adapter.js
	var AmazonImageAdapter = class {
		constructor() {
			this.marketplace = "amazon";
			this._scriptCache = null;
		}
		getProductId() {
			return document.querySelector("input#asin")?.value || document.querySelector("input[name=\"ASIN\"]")?.value || window.location.pathname.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || window.location.pathname.match(/\/gp\/product\/([A-Z0-9]{10})/)?.[1] || null;
		}
		async getHydrationImages() {
			const data = this._parseScriptData();
			if (!data) return [];
			const { ImageSource, ImageRole, createExtractedImage } = window.SSImageSchema;
			const images = [];
			const initial = data.colorImages?.initial;
			if (Array.isArray(initial)) initial.forEach((item, idx) => {
				const url = item.hiRes || item.large;
				if (!url) return;
				images.push(createExtractedImage({
					url,
					source: ImageSource.HYDRATION,
					role: idx === 0 ? ImageRole.MAIN : ImageRole.GALLERY,
					width: item.hiRes ? 3e3 : item.large ? 1500 : 0,
					height: item.hiRes ? 3e3 : item.large ? 1500 : 0,
					alt: item.variant || "Product Image",
					variantKey: null
				}));
			});
			return images;
		}
		async getDynamicAttrImages() {
			const { ImageSource, ImageRole, createExtractedImage } = window.SSImageSchema;
			const images = [];
			const selectors = [
				"#landingImage[data-a-dynamic-image]",
				"#imgBlkFront[data-a-dynamic-image]",
				"#main-image[data-a-dynamic-image]",
				".a-dynamic-image[data-a-dynamic-image]"
			];
			const seen = /* @__PURE__ */ new Set();
			for (const sel of selectors) {
				const el = document.querySelector(sel);
				if (!el) continue;
				const raw = el.getAttribute("data-a-dynamic-image");
				if (!raw) continue;
				let parsed;
				try {
					parsed = JSON.parse(raw);
				} catch {
					continue;
				}
				const url = this._largestFromMap(parsed);
				if (!url || seen.has(url)) continue;
				seen.add(url);
				const dims = parsed[url];
				images.push(createExtractedImage({
					url,
					source: ImageSource.DYNAMIC_ATTR,
					role: ImageRole.MAIN,
					width: Array.isArray(dims) ? dims[0] : 0,
					height: Array.isArray(dims) ? dims[1] : 0,
					alt: el.alt || "Product Image"
				}));
			}
			return images;
		}
		async getScriptImages() {
			const data = this._parseScriptData();
			if (!data) return [];
			return this._extractColorKeyImages(data.colorImages || {});
		}
		async getThumbnailImages() {
			const { ImageSource, ImageRole, createExtractedImage } = window.SSImageSchema;
			const images = [];
			const altImages = document.querySelector("#altImages");
			if (!altImages) return images;
			const items = altImages.querySelectorAll("li.a-spacing-small, li.item, li[class*=\"image\"]");
			for (const item of items) {
				if (this._isExcludedItem(item)) continue;
				const img = item.querySelector("img");
				if (!img || this._isExcludedImg(img)) continue;
				const url = this._hiResFromImg(img);
				if (!url) continue;
				images.push(createExtractedImage({
					url,
					source: ImageSource.THUMBNAIL,
					role: ImageRole.GALLERY,
					alt: img.alt || "Product Image"
				}));
			}
			return images;
		}
		async getModalImages() {
			if (typeof window.FullViewImageExtractor === "undefined") return [];
			try {
				const result = await new window.FullViewImageExtractor().extractAllProductImagesFromFullView();
				const { ImageSource, ImageRole, createExtractedImage } = window.SSImageSchema;
				return (result?.images || []).map((img) => createExtractedImage({
					url: img.url,
					source: ImageSource.MODAL,
					role: ImageRole.GALLERY,
					alt: img.alt || "Product Image"
				}));
			} catch {
				return [];
			}
		}
		async getVariationImages() {
			const data = this._parseScriptData();
			if (!data) return [];
			return this._extractColorKeyImages(data.colorImages || {});
		}
		_parseScriptData() {
			if (this._scriptCache !== null) return this._scriptCache;
			const scripts = document.querySelectorAll("script:not([src])");
			for (const script of scripts) {
				const text = script.textContent || "";
				if (!text.includes("ImageBlockATF") && !text.includes("colorImages")) continue;
				const atfMatch = text.match(/P\.when\(['"]A['"]\)\.register\(['"]ImageBlockATF['"],\s*function\([^)]*\)\s*\{\s*var data\s*=\s*(\{[\s\S]*?\});\s*(?:A|return)/);
				if (atfMatch) {
					const parsed = this._safeParseJson(atfMatch[1]);
					if (parsed?.colorImages) {
						this._scriptCache = { colorImages: parsed.colorImages };
						return this._scriptCache;
					}
				}
				const ciMatch = text.match(/"colorImages"\s*:\s*(\{[\s\S]{20,8000}?\})\s*[,}]/);
				if (ciMatch) {
					const parsed = this._safeParseJson(`{"colorImages":${ciMatch[1]}}`);
					if (parsed?.colorImages) {
						this._scriptCache = { colorImages: parsed.colorImages };
						return this._scriptCache;
					}
				}
			}
			this._scriptCache = null;
			return null;
		}
		_safeParseJson(str) {
			try {
				return JSON.parse(str);
			} catch {}
			try {
				return JSON.parse(this._repairJson(str));
			} catch {}
			return null;
		}
		_repairJson(str) {
			let s = str;
			s = s.replace(/,(\s*[}\]])/g, "$1");
			s = s.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)(\s*:)/g, "$1\"$2\"$3");
			s = s.replace(/Date\.now\(\)/g, "0");
			s = s.replace(/\bundefined\b/g, "null");
			s = s.replace(/\/\/[^\n"]*/g, "");
			s = s.replace(/\/{3,}[\s\S]*?\/{3,}/g, "\"\"");
			return s;
		}
		_extractColorKeyImages(colorImages) {
			const { ImageSource, ImageRole, createExtractedImage } = window.SSImageSchema;
			const images = [];
			for (const key in colorImages) {
				const entry = colorImages[key];
				const item = Array.isArray(entry) ? entry[0] : entry;
				if (!item) continue;
				const url = item.hiRes || item.large;
				if (!url) continue;
				images.push(createExtractedImage({
					url,
					source: ImageSource.SCRIPT,
					role: ImageRole.VARIATION,
					alt: key,
					variantKey: key,
					width: item.hiRes ? 3e3 : 0
				}));
			}
			return images;
		}
		_largestFromMap(map) {
			if (!map || typeof map !== "object") return null;
			return Object.keys(map).reduce((best, url) => {
				if (!best) return url;
				const dimA = map[best];
				const dimB = map[url];
				const scoreA = Array.isArray(dimA) ? dimA[0] * dimA[1] : 0;
				return (Array.isArray(dimB) ? dimB[0] * dimB[1] : 0) > scoreA ? url : best;
			}, null);
		}
		_hiResFromImg(img) {
			return img.getAttribute("data-old-hires") || (() => {
				const raw = img.getAttribute("data-a-dynamic-image");
				if (!raw) return null;
				try {
					return this._largestFromMap(JSON.parse(raw));
				} catch {
					return null;
				}
			})() || (img.src && img.src.startsWith("http") ? img.src : null);
		}
		_isExcludedItem(item) {
			const cls = item.className || "";
			const html = item.innerHTML || "";
			return cls.includes("video") || cls.includes("360") || cls.includes("spin") || html.includes("360") || item.querySelector("[class*=\"video\"],[class*=\"360\"],[class*=\"spin\"]") || cls.includes("aok-hidden") || item.style?.display === "none";
		}
		_isExcludedImg(img) {
			const src = (img.src || "").toLowerCase();
			const alt = (img.alt || "").toLowerCase();
			const cls = (img.className || "").toLowerCase();
			if ([
				"video",
				"play-button",
				"play_icon",
				"play-icon",
				"360",
				"spin",
				"sprite",
				"icon",
				"transparent-pixel",
				"spacer",
				"loading",
				"placeholder"
			].some((p) => src.includes(p) || alt.includes(p) || cls.includes(p))) return true;
			const w = img.naturalWidth || img.width || 0;
			const h = img.naturalHeight || img.height || 0;
			if (w > 0 && w < 30 && h > 0 && h < 30) return true;
			return false;
		}
	};
	if (typeof window !== "undefined") window.AmazonImageAdapter = AmazonImageAdapter;
	//#endregion
	//#region common/images/fallback/modal-click-extractor.js
	var ModalClickExtractor = class {
		constructor() {
			this._seenIds = /* @__PURE__ */ new Set();
		}
		async extract() {
			const { ImageSource, ImageRole, createExtractedImage } = window.SSImageSchema || {};
			if (!createExtractedImage) return [];
			if (typeof window.FullViewImageExtractor !== "undefined") try {
				return ((await new window.FullViewImageExtractor().extractAllProductImagesFromFullView())?.images || []).map((img) => createExtractedImage({
					url: img.url,
					source: ImageSource.MODAL,
					role: ImageRole.GALLERY,
					alt: img.alt || "Product Image"
				}));
			} catch (err) {
				console.warn("[ModalClickExtractor] FullViewImageExtractor failed:", err?.message);
			}
			return this._standaloneWalk(createExtractedImage, ImageSource, ImageRole);
		}
		async _standaloneWalk(createExtractedImage, ImageSource, ImageRole) {
			this._seenIds.clear();
			const images = [];
			const mainImg = document.querySelector("#landingImage, #imgBlkFront, #main-image");
			if (!mainImg) return images;
			const clickTarget = mainImg.closest("a, button, [role=\"button\"]") || mainImg.parentElement;
			if (!clickTarget) return images;
			clickTarget.click();
			const modal = await this._waitFor(() => this._getModal(), 7e3);
			if (!modal) return images;
			const thumbs = await this._waitFor(() => {
				const list = this._getModalThumbs(modal);
				return list.length ? list : null;
			}, 5e3);
			for (const thumb of thumbs || []) try {
				const before = this._modalSig(modal);
				(thumb.closest("button, a, [role=\"button\"]") || thumb).click();
				await this._waitFor(() => this._modalSig(modal) !== before, 5e3);
				const mainEl = this._getModalMain(modal);
				const url = this._hiResFromImg(mainEl) || thumb.src;
				if (!url) continue;
				const baseId = this._baseId(url);
				if (baseId && this._seenIds.has(baseId)) continue;
				if (baseId) this._seenIds.add(baseId);
				images.push(createExtractedImage({
					url: this._maxRes(url),
					source: ImageSource.MODAL,
					role: ImageRole.GALLERY,
					alt: mainEl?.alt || "Product Image"
				}));
			} catch {}
			this._closeModal();
			return images;
		}
		_getModal() {
			return document.querySelector("[role=\"dialog\"][aria-modal=\"true\"]") || document.querySelector("#a-popover-lgtbox") || document.querySelector(".a-modal") || document.querySelector("#ivLargeImage") || null;
		}
		_getModalThumbs(modal) {
			return Array.from(modal.querySelectorAll("img.imageThumbnail, .imageThumbnail img, #ivThumbs img, [data-index] img")).filter((img) => {
				const src = (img.src || "").toLowerCase();
				return src.includes("media-amazon") && src.includes("/images/i/") && !src.includes("play") && !src.includes("video") && !src.includes("360");
			});
		}
		_getModalMain(modal) {
			const imgs = Array.from(modal.querySelectorAll("img[src*=\"media-amazon\"], img[data-old-hires]"));
			if (!imgs.length) return null;
			const withMeta = imgs.find((img) => img.getAttribute("data-old-hires") || img.getAttribute("data-a-dynamic-image"));
			if (withMeta) return withMeta;
			return imgs.reduce((best, cur) => cur.clientWidth * cur.clientHeight > best.clientWidth * best.clientHeight ? cur : best, imgs[0]);
		}
		_modalSig(modal) {
			const img = this._getModalMain(modal);
			return img?.getAttribute("data-old-hires") || img?.getAttribute("data-a-dynamic-image") || img?.src || null;
		}
		_hiResFromImg(img) {
			if (!img) return null;
			const oh = img.getAttribute("data-old-hires");
			if (oh) return oh;
			const dyn = img.getAttribute("data-a-dynamic-image");
			if (dyn) try {
				const map = JSON.parse(dyn);
				return Object.keys(map).reduce((best, url) => {
					if (!best) return url;
					const a = (map[best]?.[0] || 0) * (map[best]?.[1] || 0);
					return (map[url]?.[0] || 0) * (map[url]?.[1] || 0) > a ? url : best;
				}, null);
			} catch {}
			return img.getAttribute("src") || null;
		}
		_maxRes(url) {
			if (!url) return url;
			if (url.includes("._")) return url.split("._")[0] + (url.match(/\.(jpg|jpeg|png|webp)$/i)?.[0] || ".jpg");
			return url.replace(/\.(jpg|jpeg|png|webp)$/i, "._AC_SL3000_.$1");
		}
		_baseId(url) {
			return url?.match(/\/images\/I\/([^/]+?)(?:\._|\.(?:jpg|jpeg|png|webp))/i)?.[1] || null;
		}
		_closeModal() {
			document.dispatchEvent(new KeyboardEvent("keydown", {
				key: "Escape",
				keyCode: 27
			}));
			document.querySelector("[data-action=\"close\"], .a-button-close, [aria-label*=\"Close\"]")?.click();
		}
		_waitFor(fn, timeoutMs = 5e3, intervalMs = 50) {
			return new Promise((resolve) => {
				const start = Date.now();
				const tick = () => {
					try {
						const v = fn();
						if (v) return resolve(v);
					} catch {}
					if (Date.now() - start >= timeoutMs) return resolve(null);
					setTimeout(tick, intervalMs);
				};
				tick();
			});
		}
	};
	if (typeof window !== "undefined") window.SSModalClickExtractor = ModalClickExtractor;
	//#endregion
	//#region common/amazon_image_extractor.js
	var ComprehensiveAmazonImageExtractor = class {
		constructor() {
			this.images = /* @__PURE__ */ new Map();
			this.altMap = /* @__PURE__ */ new Map();
			this.highQualityImages = [];
			this.currentASIN = null;
			this.extractedBaseUrls = /* @__PURE__ */ new Set();
		}
		getCurrentASIN() {
			if (this.currentASIN) return this.currentASIN;
			this.currentASIN = document.querySelector("input#asin")?.value || document.querySelector("input[name=\"ASIN\"]")?.value || window.location.pathname.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || window.location.pathname.match(/\/gp\/product\/([A-Z0-9]{10})/)?.[1] || "";
			console.log("📦 Current product ASIN:", this.currentASIN);
			return this.currentASIN;
		}
		sanitizeAltText(text) {
			if (!text) return "Product Image";
			return text.replace(/\b(amazon|prime|alexa|kindle|fire tv|echo|basics)\b/gi, "").replace(/\s+/g, " ").trim() || "Product Image";
		}
		async extractAllImages() {
			console.log("🖼️ [ComprehensiveExtractor] Starting high-res image extraction...");
			this.images.clear();
			this.altMap.clear();
			this.highQualityImages = [];
			this.extractedBaseUrls.clear();
			this.currentASIN = null;
			const asin = this.getCurrentASIN();
			console.log("📦 ASIN:", asin || "not found");
			await this.waitForPageLoad();
			await this.safeWait(500);
			const methods = [
				{
					name: "Modal Extraction",
					fn: () => this.extractFromImageModal()
				},
				{
					name: "altImages Gallery",
					fn: () => this.extractFromAltImages()
				},
				{
					name: "ImageBlock Data",
					fn: () => this.extractFromImageBlock()
				},
				{
					name: "Script JSON Data",
					fn: () => this.extractFromScriptData()
				},
				{
					name: "Fallback Selectors",
					fn: () => this.extractFallback()
				}
			];
			for (const method of methods) try {
				await method.fn();
				console.log(`  ✓ ${method.name}: found ${this.images.size} images so far`);
			} catch (error) {
				console.warn(`  ✗ ${method.name} error:`, error.message);
			}
			this.transformToMaxResolution();
			await this.validateAndFormatOutput();
			console.log(`🖼️ Final result: ${this.highQualityImages.length} HIGH_RES_PRODUCT_IMAGES`);
			return this.highQualityImages;
		}
		safeWait(ms) {
			return new Promise((resolve) => setTimeout(resolve, ms));
		}
		async waitForPageLoad() {
			return new Promise((resolve) => {
				if (document.readyState === "complete") resolve();
				else {
					window.addEventListener("load", resolve, { once: true });
					setTimeout(resolve, 5e3);
				}
			});
		}
		async extractFromImageModal() {
			const mainImage = document.querySelector("#landingImage, #imgBlkFront, #main-image");
			if (!mainImage) return;
			document.querySelector("#ivLargeImage, .iv-large-image, #imageBlockContainer");
			this.extractHighResFromElement(mainImage);
			const imageViewer = document.querySelector("#imageBlock_feature_div, #imageBlockContainer");
			if (imageViewer) {
				const allImgs = imageViewer.querySelectorAll("img[data-old-hires], img[data-a-dynamic-image]");
				for (const img of allImgs) if (!this.isExcludedImage(img)) this.extractHighResFromElement(img);
			}
		}
		async extractFromAltImages() {
			const altImages = document.querySelector("#altImages");
			if (!altImages) {
				console.log("  #altImages not found");
				return;
			}
			const allItems = altImages.querySelectorAll("li.a-spacing-small, li.item, li[class*=\"image\"]");
			console.log(`  Found ${allItems.length} thumbnail items in #altImages`);
			let imageCount = 0;
			for (const item of allItems) {
				if (this.isExcludedThumbnail(item)) continue;
				const img = item.querySelector("img");
				if (!img) continue;
				if (this.isExcludedImage(img)) continue;
				if (this.extractHighResFromElement(img)) imageCount++;
				await this.safeWait(50);
			}
			console.log(`  Extracted ${imageCount} high-res images from #altImages`);
		}
		extractFromImageBlock() {
			const imageBlock = document.querySelector("#imageBlock, #imageBlock_feature_div");
			if (!imageBlock) return;
			for (const sel of [
				"#landingImage",
				"#imgBlkFront",
				"#main-image",
				".a-dynamic-image[data-old-hires]",
				".a-dynamic-image[data-a-dynamic-image]"
			]) {
				const img = document.querySelector(sel);
				if (img && !this.isExcludedImage(img)) this.extractHighResFromElement(img);
			}
			imageBlock.querySelectorAll("img[data-old-hires], img[data-a-dynamic-image]").forEach((img) => {
				if (!this.isExcludedImage(img)) this.extractHighResFromElement(img);
			});
		}
		extractFromScriptData() {
			const scripts = document.querySelectorAll("script:not([src])");
			for (const script of scripts) {
				const content = script.textContent || "";
				if (content.includes("colorImages") || content.includes("ImageBlockATF")) this.parseColorImagesData(content);
			}
		}
		parseColorImagesData(content) {
			for (const pattern of [
				/'initial'\s*:\s*(\[[\s\S]*?\])\s*[,}]/,
				/"initial"\s*:\s*(\[[\s\S]*?\])\s*[,}]/,
				/colorImages.*?'initial'\s*:\s*(\[[\s\S]*?\])/,
				/"colorImages"[\s\S]*?"initial"\s*:\s*(\[[\s\S]*?\])/
			]) {
				const match = content.match(pattern);
				if (match) try {
					let jsonStr = match[1].replace(/'/g, "\"").replace(/,\s*]/g, "]").replace(/,\s*}/g, "}");
					const images = JSON.parse(jsonStr);
					if (Array.isArray(images)) images.forEach((item) => {
						let url = item.hiRes || item.large;
						if (!url && item.main) {
							if (typeof item.main === "string") url = item.main;
							else if (typeof item.main === "object") url = this.getLargestFromDynamicMap(item.main);
						}
						if (url && this.isValidProductImageUrl(url)) {
							this.addImageWithDedup(url, item.variant || "Product Image");
							console.log(`    ✓ JSON hiRes: ${url.substring(0, 60)}...`);
						}
					});
				} catch (e) {
					this.extractUrlsWithRegex(match[1]);
				}
			}
		}
		extractUrlsWithRegex(text) {
			const urlPattern = /https?:\/\/[a-z0-9.-]*(?:media-amazon|images-amazon|ssl-images-amazon)[^"'\s,\]]+\.(jpg|jpeg|png|webp)/gi;
			let match;
			while ((match = urlPattern.exec(text)) !== null) {
				let url = match[0].replace(/\\u002F/g, "/").replace(/\\/g, "");
				if (this.isValidProductImageUrl(url)) this.addImageWithDedup(url, "Product Image");
			}
		}
		extractFallback() {
			for (const sel of [
				"#imgTagWrapperId img",
				"#main-image-container img",
				".a-dynamic-image-container img",
				"#ivLargeImage img",
				".imgTagWrapper img",
				"[data-action=\"thumb-action\"] img"
			]) document.querySelectorAll(sel).forEach((img) => {
				if (!this.isExcludedImage(img)) this.extractHighResFromElement(img);
			});
		}
		extractHighResFromElement(img) {
			let highResUrl = null;
			let altText = img.alt || "Product Image";
			const oldHires = img.dataset?.oldHires || img.getAttribute("data-old-hires");
			if (oldHires && this.isValidProductImageUrl(oldHires)) {
				highResUrl = oldHires;
				console.log(`    ✓ Found data-old-hires: ${highResUrl.substring(0, 60)}...`);
			}
			if (!highResUrl) {
				const dynamicData = img.dataset?.aDynamicImage || img.getAttribute("data-a-dynamic-image");
				if (dynamicData) try {
					const parsed = JSON.parse(dynamicData);
					highResUrl = this.getLargestFromDynamicMap(parsed);
					if (highResUrl) console.log(`    ✓ Found from dynamic-image: ${highResUrl.substring(0, 60)}...`);
				} catch (e) {
					console.warn("    Failed to parse data-a-dynamic-image");
				}
			}
			if (!highResUrl && img.src && this.isValidProductImageUrl(img.src)) highResUrl = img.src;
			if (highResUrl) return this.addImageWithDedup(highResUrl, altText);
			return false;
		}
		getLargestFromDynamicMap(imageMap) {
			if (!imageMap || typeof imageMap !== "object") return null;
			const urls = Object.keys(imageMap);
			if (urls.length === 0) return null;
			return urls.reduce((best, url) => {
				if (!this.isValidProductImageUrl(url)) return best;
				if (!best) return url;
				const sizeA = this.getResolutionScore(imageMap[best]);
				return this.getResolutionScore(imageMap[url]) > sizeA ? url : best;
			}, null);
		}
		getResolutionScore(dimensions) {
			if (Array.isArray(dimensions) && dimensions.length >= 2) return (dimensions[0] || 0) * (dimensions[1] || 0);
			return 0;
		}
		addImageWithDedup(url, altText) {
			const baseUrl = this.getBaseImageUrl(url);
			if (this.extractedBaseUrls.has(baseUrl)) return false;
			this.extractedBaseUrls.add(baseUrl);
			this.images.set(url, { alt: altText });
			this.altMap.set(url, altText);
			return true;
		}
		getBaseImageUrl(url) {
			if (!url) return "";
			const match = url.match(/\/images\/I\/([A-Za-z0-9._+-]+)/);
			if (match) return match[1].split("._")[0];
			return url;
		}
		isExcludedThumbnail(item) {
			if (!item) return true;
			const classList = item.className || "";
			const innerHTML = item.innerHTML || "";
			if (classList.includes("video") || item.querySelector(".videoThumbnail, [class*=\"video\"], .a-video")) return true;
			if (classList.includes("360") || classList.includes("spin") || innerHTML.includes("360") || item.querySelector("[class*=\"360\"], [class*=\"spin\"]")) return true;
			if (classList.includes("aok-hidden") || item.style.display === "none") return true;
			return false;
		}
		isExcludedImage(img) {
			if (!img) return true;
			const src = (img.src || "").toLowerCase();
			const alt = (img.alt || "").toLowerCase();
			const classList = (img.className || "").toLowerCase();
			if (src.includes("video") || src.includes("play-button") || src.includes("play_icon") || src.includes("play-icon") || classList.includes("video")) return true;
			if (src.includes("360") || src.includes("spin") || alt.includes("360") || classList.includes("360")) return true;
			if (src.includes("sprite") || src.includes("icon") || src.includes("transparent-pixel") || src.includes("spacer") || src.includes("loading") || src.includes("placeholder")) return true;
			const width = img.naturalWidth || img.width || 0;
			const height = img.naturalHeight || img.height || 0;
			if (width > 0 && width < 30 && height > 0 && height < 30) return true;
			return false;
		}
		isValidProductImageUrl(url) {
			if (!url || typeof url !== "string") return false;
			if (url.length < 20) return false;
			if (![
				"images-na.ssl-images-amazon.com",
				"m.media-amazon.com",
				"images-amazon.com",
				"images-eu.ssl-images-amazon.com",
				"images-fe.ssl-images-amazon.com"
			].some((domain) => url.includes(domain))) return false;
			if (!url.includes("/images/I/")) return false;
			const excludePatterns = [
				"sprite",
				"icon",
				"logo",
				"banner",
				"transparent-pixel",
				"badge",
				"button",
				"nav",
				"header",
				"footer",
				"review",
				"customer",
				"avatar",
				"profile",
				"spacer",
				"loading",
				"video",
				"play-button",
				"play_icon",
				"play-icon",
				"360",
				"spin",
				"rotate",
				"gif",
				"thumb_",
				"_thumb",
				"prime",
				"shipping",
				"delivery",
				"cart",
				"wishlist"
			];
			const lowerUrl = url.toLowerCase();
			return !excludePatterns.some((pattern) => lowerUrl.includes(pattern));
		}
		forceMaxResolution(originalUrl) {
			if (!originalUrl) return originalUrl;
			let url = originalUrl;
			const baseMatch = url.match(/^(.*?\/images\/I\/[A-Za-z0-9._+-]+)\._.*?\.(jpg|jpeg|png|webp)$/i);
			if (baseMatch) url = `${baseMatch[1]}._AC_SL3000_.${baseMatch[2]}`;
			else {
				[
					/_AC_S[XLYS]\d+_/gi,
					/_AC_U[SXYL]\d+_/gi,
					/_S[SXYL]\d+_/gi,
					/_U[SXYL]\d+_/gi,
					/_CR\d+,\d+,\d+,\d+_/gi,
					/_SL\d+_/gi
				].forEach((pattern) => {
					if (pattern.test(url)) url = url.replace(pattern, "_AC_SL3000_");
				});
				if (!url.includes("_AC_SL3000_") && !url.includes("._")) {
					const extMatch = url.match(/\.(jpg|jpeg|png|webp)$/i);
					if (extMatch) url = url.replace(extMatch[0], `._AC_SL3000_${extMatch[0]}`);
				}
			}
			return url;
		}
		transformToMaxResolution() {
			const originalUrls = Array.from(this.images.keys());
			const transformed = /* @__PURE__ */ new Map();
			originalUrls.forEach((url) => {
				const maxRes = this.forceMaxResolution(url);
				const metadata = this.images.get(url);
				const baseUrl = this.getBaseImageUrl(maxRes);
				if (!transformed.has(baseUrl)) transformed.set(baseUrl, {
					url: maxRes,
					...metadata
				});
			});
			this.images.clear();
			transformed.forEach((data, baseUrl) => {
				this.images.set(data.url, data);
			});
			console.log(`  🔄 Transformed ${originalUrls.length} → ${this.images.size} max-resolution URLs`);
		}
		async validateAndFormatOutput() {
			const urls = Array.from(this.images.keys());
			console.log(`  📋 Formatting ${urls.length} images for output...`);
			let index = 0;
			for (const url of urls) {
				if (!this.isValidProductImageUrl(url)) continue;
				const metadata = this.images.get(url) || {};
				this.highQualityImages.push({
					index,
					url,
					type: "HIGH_RES_PRODUCT_IMAGE",
					alt: this.sanitizeAltText(metadata.alt)
				});
				index++;
			}
			this.highQualityImages.sort((a, b) => a.index - b.index);
		}
	};
	if (typeof window !== "undefined") window.ComprehensiveAmazonImageExtractor = ComprehensiveAmazonImageExtractor;
	//#endregion
	//#region common/full_view_image_extractor.js
	var FullViewImageExtractor = class {
		constructor() {
			this.results = {
				productTitle: "",
				totalImages: 0,
				images: [],
				timestamp: (/* @__PURE__ */ new Date()).toISOString()
			};
			this._seenBaseIds = /* @__PURE__ */ new Set();
		}
		/**
		* Main extraction method - clicks through full-view modal to extract all images
		* @returns {Promise<Object>} Results object with product title, images array, and metadata
		*/
		async extractAllProductImagesFromFullView() {
			console.log("🖼️ [FullViewExtractor] Starting interactive image extraction...");
			this._seenBaseIds.clear();
			this.results = {
				productTitle: document.querySelector("h1, #productTitle")?.innerText || "Unknown Product",
				totalImages: 0,
				images: [],
				timestamp: (/* @__PURE__ */ new Date()).toISOString()
			};
			try {
				const mainImg = document.querySelector("#landingImage, #imgBlkFront, #main-image, .a-dynamic-image");
				const clickable = mainImg?.closest("a, button, div") || mainImg?.parentElement;
				if (!clickable) throw new Error("Could not find main product image to click");
				clickable.click();
				console.log("✓ Clicked main image, waiting for modal...");
				const modalRoot = await this.waitFor(() => this.getModalRoot(), { timeoutMs: 7e3 });
				if (!modalRoot) throw new Error("Modal did not appear");
				const thumbnails = await this.waitFor(() => {
					const list = this.getModalThumbnails(modalRoot);
					return list.length > 0 ? list : null;
				}, { timeoutMs: 7e3 });
				const thumbList = Array.isArray(thumbnails) ? thumbnails : [];
				console.log(`✓ Found ${thumbList.length} thumbnails to extract`);
				for (let i = 0; i < thumbList.length; i++) try {
					const thumb = thumbList[i];
					const clickableThumb = thumb.closest("button, a, [role=\"button\"]") || thumb;
					const beforeSig = this.getCurrentModalImageSignature(modalRoot);
					clickableThumb.click();
					await this.waitFor(() => {
						const afterSig = this.getCurrentModalImageSignature(modalRoot);
						return afterSig && afterSig !== beforeSig;
					}, { timeoutMs: 5e3 });
					const mainImageElement = this.getModalMainImage(modalRoot);
					let imageUrl = this.extractHiResUrlFromImg(mainImageElement);
					if (!imageUrl) imageUrl = thumb.src || thumb.getAttribute("data-src") || null;
					if (imageUrl) imageUrl = this.getMaxResolutionUrl(imageUrl);
					if (!imageUrl) {
						console.log(`  ✗ [${i + 1}/${thumbList.length}] No image URL found`);
						continue;
					}
					const baseId = this.getBaseImageId(imageUrl);
					if (baseId && this._seenBaseIds.has(baseId)) {
						console.log(`  ⊘ Skipped duplicate image`);
						continue;
					}
					if (baseId) this._seenBaseIds.add(baseId);
					this.results.images.push({
						index: this.results.images.length,
						url: imageUrl,
						type: "HIGH_RES_PRODUCT_IMAGE",
						alt: mainImageElement?.alt || `Image ${i + 1}`
					});
					console.log(`  ✓ [${this.results.images.length}/${thumbList.length}] ${imageUrl.substring(0, 90)}...`);
				} catch (error) {
					console.warn(`  ✗ Error on image ${i + 1}:`, error.message);
				}
				this.closeModal();
				this.results.totalImages = this.results.images.length;
				console.log(`🖼️ [FullViewExtractor] Extraction complete: ${this.results.totalImages} images`);
				return this.results;
			} catch (error) {
				console.error("❌ [FullViewExtractor] Error extracting images:", error);
				this.closeModal();
				return this.results;
			}
		}
		getModalRoot() {
			return document.querySelector("[role=\"dialog\"][aria-modal=\"true\"]") || document.querySelector("#a-popover-lgtbox") || document.querySelector(".a-modal") || document.querySelector("#ivLargeImage")?.closest("[role=\"dialog\"], .a-modal, #a-popover-lgtbox") || document.querySelector("#ivLargeImage") || null;
		}
		getModalThumbnails(modalRoot) {
			return Array.from(modalRoot.querySelectorAll("img.imageThumbnail, .imageThumbnail img, [role=\"button\"][aria-label*=\"image\"] img, img[data-index], #ivThumbs img")).filter((el) => {
				const src = (el.src || el.getAttribute("data-src") || "").toLowerCase();
				const aria = (el.closest("[aria-label]")?.getAttribute("aria-label") || "").toLowerCase();
				const cls = (el.className || "").toLowerCase();
				if (!src.includes("media-amazon") || !src.includes("/images/i/")) return false;
				if (aria.includes("video") || aria.includes("360")) return false;
				if (cls.includes("video") || cls.includes("360") || cls.includes("spin")) return false;
				if (src.includes("play") || src.includes("video")) return false;
				return true;
			});
		}
		getModalMainImage(modalRoot) {
			const imgs = Array.from(modalRoot.querySelectorAll("img[src*=\"media-amazon\"], img[data-old-hires], img[data-a-dynamic-image]"));
			if (imgs.length === 0) return null;
			const withMeta = imgs.find((img) => img.getAttribute("data-old-hires") || img.getAttribute("data-a-dynamic-image"));
			if (withMeta) return withMeta;
			return imgs.reduce((best, cur) => {
				const a = (best?.clientWidth || 0) * (best?.clientHeight || 0);
				return (cur?.clientWidth || 0) * (cur?.clientHeight || 0) > a ? cur : best;
			}, imgs[0]);
		}
		getCurrentModalImageSignature(modalRoot) {
			const img = this.getModalMainImage(modalRoot);
			if (!img) return null;
			return img.getAttribute("data-old-hires") || img.getAttribute("data-a-dynamic-image") || img.getAttribute("src") || null;
		}
		extractHiResUrlFromImg(imgEl) {
			if (!imgEl) return null;
			const oldHires = imgEl.getAttribute("data-old-hires");
			if (oldHires) return oldHires;
			const dynamicData = imgEl.getAttribute("data-a-dynamic-image");
			if (dynamicData) try {
				const parsed = JSON.parse(dynamicData);
				const urls = Object.keys(parsed);
				if (urls.length > 0) return urls.reduce((best, url) => {
					const sizeA = (parsed[best]?.[0] || 0) * (parsed[best]?.[1] || 0);
					return (parsed[url]?.[0] || 0) * (parsed[url]?.[1] || 0) > sizeA ? url : best;
				});
			} catch (e) {}
			return imgEl.getAttribute("src") || null;
		}
		/**
		* Transform URL to absolute maximum resolution
		* Removes all size qualifiers and upgrades to highest quality (SL3000)
		*/
		getMaxResolutionUrl(url) {
			if (!url) return url;
			let maxUrl = url;
			if (maxUrl.includes("._")) maxUrl = maxUrl.split("._")[0] + (maxUrl.match(/\.(jpg|jpeg|png|webp)$/i)?.[0] || ".jpg");
			[
				{
					pattern: /_AC_S[XY]\d+_/g,
					replacement: "_AC_SL3000_"
				},
				{
					pattern: /_AC_U[SXYL]\d+_/g,
					replacement: "_AC_SL3000_"
				},
				{
					pattern: /_SS\d+_/g,
					replacement: "_SL3000_"
				},
				{
					pattern: /_SX\d+_/g,
					replacement: "_SL3000_"
				},
				{
					pattern: /_SY\d+_/g,
					replacement: "_SL3000_"
				},
				{
					pattern: /_SL\d+_/g,
					replacement: "_SL3000_"
				}
			].forEach(({ pattern, replacement }) => {
				maxUrl = maxUrl.replace(pattern, replacement);
			});
			if (!maxUrl.includes("_SL3000_") && !maxUrl.includes("_AC_SL3000_")) {
				const ext = maxUrl.match(/\.(jpg|jpeg|png|webp)$/i)?.[0];
				if (ext) maxUrl = maxUrl.replace(ext, `._AC_SL3000_${ext}`);
			}
			return maxUrl;
		}
		getBaseImageId(url) {
			if (!url) return null;
			return url.match(/\/images\/I\/([^/]+?)(?:\._|\.(?:jpg|jpeg|png|webp))/i)?.[1] || null;
		}
		/**
		* Helper method to close the full-view modal
		*/
		closeModal() {
			try {
				document.dispatchEvent(new KeyboardEvent("keydown", {
					key: "Escape",
					keyCode: 27
				}));
				const closeBtn = document.querySelector("[data-action=\"close\"], .a-button-close, [aria-label*=\"Close\"]");
				if (closeBtn) closeBtn.click();
				console.log("✓ Closed full-view modal");
			} catch (error) {
				console.warn("⚠️ Could not close modal:", error.message);
			}
		}
		/**
		* Wait until a condition returns a truthy value
		*/
		waitFor(fn, { timeoutMs = 5e3, intervalMs = 50 } = {}) {
			const start = Date.now();
			return new Promise((resolve) => {
				const tick = () => {
					try {
						const val = fn();
						if (val) return resolve(val);
					} catch (_) {}
					if (Date.now() - start >= timeoutMs) return resolve(null);
					setTimeout(tick, intervalMs);
				};
				tick();
			});
		}
		/**
		* Copy all image URLs to clipboard
		* @returns {Promise<boolean>} Success status
		*/
		async copyUrlsToClipboard() {
			try {
				const urls = this.results.images.map((img) => img.url).join("\n");
				await navigator.clipboard.writeText(urls);
				console.log("✓ All URLs copied to clipboard!");
				return true;
			} catch (error) {
				console.error("❌ Failed to copy to clipboard:", error);
				return false;
			}
		}
		/**
		* Get results in a format compatible with the existing extractor
		* @returns {Array} Array of image objects with url and alt properties
		*/
		getCompatibleResults() {
			return this.results.images.map((img) => ({
				url: img.url,
				alt: img.alt
			}));
		}
	};
	if (typeof window !== "undefined") window.FullViewImageExtractor = FullViewImageExtractor;
	//#endregion
	//#region content_scripts/amazon-variant-scraper.js
	/**
	* amazon-variant-scraper.js — isolated world content script.
	* Algorithm matches SuperDS amazon.ts getVariations() exactly.
	*/
	(function() {
		"use strict";
		/** Escapes quotes that sit inside a string; a quote closes only before , ] } or a key's colon. */
		function _fixQuotes(raw) {
			let out = "", inStr = false, prevBackslash = false;
			for (let i = 0; i < raw.length; i++) {
				const char = raw[i];
				if (char === "\\") {
					out += char;
					prevBackslash = !prevBackslash;
					continue;
				}
				if (char === "\"" && !prevBackslash) {
					if (!inStr) {
						inStr = true;
						out += char;
					} else {
						let j = i + 1;
						while (j < raw.length && /\s/.test(raw[j])) j++;
						const next = raw[j];
						let closes = next === void 0 || next === "," || next === "]" || next === "}";
						if (!closes && next === ":") {
							let afterColon = j + 1;
							while (afterColon < raw.length && /\s/.test(raw[afterColon])) afterColon++;
							const nextValueStart = raw[afterColon];
							closes = nextValueStart === "\"" || nextValueStart === "{" || nextValueStart === "[" || nextValueStart === "t" || nextValueStart === "f" || nextValueStart === "n" || nextValueStart === "-" || nextValueStart === void 0 || nextValueStart >= "0" && nextValueStart <= "9";
						}
						if (closes) {
							inStr = false;
							out += char;
						} else out += "\\\"";
					}
					prevBackslash = false;
					continue;
				}
				out += char;
				prevBackslash = false;
			}
			return out;
		}
		/** True when the quote at `pos` has an even number of backslashes before it. */
		function _isUnescaped(str, pos) {
			if (str[pos] !== "\"") return false;
			let backslashes = 0, i = pos - 1;
			while (i >= 0 && str[i] === "\\") {
				backslashes++;
				i--;
			}
			return backslashes % 2 === 0;
		}
		/** Parses JSON; on failure escapes the quote before the reported position and tries again. */
		function _robustParse(raw, maxTries = 30) {
			let json = raw, lastPos = -1;
			for (let attempt = 0; attempt < maxTries; attempt++) try {
				return JSON.parse(json);
			} catch (e) {
				const positionMatch = e.message && e.message.match(/position (\d+)/);
				if (!positionMatch) throw e;
				const pos = parseInt(positionMatch[1]);
				if (pos === lastPos) throw e;
				lastPos = pos;
				let quotePos = pos - 1;
				while (quotePos >= 0 && !_isUnescaped(json, quotePos)) quotePos--;
				if (quotePos < 0) throw e;
				json = json.substring(0, quotePos) + "\\\"" + json.substring(quotePos + 1);
			}
			throw new Error("Could not repair JSON");
		}
		/** Removes "key": value pairs whose value is not nested. */
		function _removeKey(json, key) {
			const pairPattern = new RegExp(`\\s*"${key}"\\s*:\\s*[^,}]+(?:,|\\s*)?`, "g");
			return json.replace(pairPattern, "").replace(/,\s*}/g, "}").replace(/,\s*]/g, "]");
		}
		function _balanceBraces(json) {
			let open = 0, close = 0;
			for (const char of json) {
				if (char === "{") open++;
				if (char === "}") close++;
			}
			if (open > close) json += "}".repeat(open - close);
			return json;
		}
		/** Full pre-parse cleanup — matches SuperDS normalization pipeline exactly. */
		function _prepareJson(raw) {
			let json = raw;
			json = json.replace(/\/\/\/\/\/[\s\S]*?\/\/\/\/\//g, "");
			json = json.replaceAll("\"", "'").replaceAll("'", "\"");
			json = json.replace(/,\s*\/\s*/g, ",");
			json = json.replace(/A\.\$\.(?:parseJSON|parse)\([\s\S]*?\)/g, "\"\"");
			json = json.replaceAll("Date.now()", "0");
			json = json.replaceAll("Raw Data", "\"Raw Data\"");
			json = json.replace(/\r?\n/g, "");
			json = _removeKey(json, "ajaxUrlParams");
			json = json.replace(/,\s*]/g, "]").replace(/,\s*}/g, "}");
			json = _removeKey(json, "ajaxUrlParams");
			json = _fixQuotes(json);
			json = json.trim();
			json = json.replace(/\/\/\/\/\/[\s\S]*?\/\/\/\/\//g, "");
			json = json.replace(/(['"])?([a-zA-Z0-9_]+)\1\s*:/g, "\"$2\":");
			json = json.replace(/"{2}https":\/\//g, "\"https://");
			json = json.replace(/"{2}(\d{2})":(\d{2})"/g, "\"$1:$2\"");
			json = json.replace(/""([^"]+_[^"]+)"/g, "\"$1");
			json = json.replace("\"Your current selection \"is\": \"", "\"\"");
			json = json.replace(/\("([^"]+)":/g, "($1:");
			json = _balanceBraces(json);
			return json;
		}
		function _parseWindowJson(raw) {
			return _robustParse(_prepareJson(raw));
		}
		/**
		* SuperDS getWindowScriptData() — finds 4 blocks:
		*  id 0 → jQuery.parseJSON sig "title"           → jqueryData  (has colorImages, visualDimensions)
		*  id 1 → dataToReturn sig "twister-js-init-dpx" → variationData
		*  id 2 → jQuery.parseJSON sig "ImageBlockBTF"   → btfData (secondary colorImages)
		*  id 3 → P.when ImageBlockATF                   → imageData (colorImages.initial hiRes)
		*/
		function getWindowScriptData() {
			const PATTERNS = [
				{
					sig: "title",
					re: /jQuery\.parseJSON\(\s*(['"])((?:\\.|(?!\1).)*?)\1\s*\)/
				},
				{
					sig: "twister-js-init-dpx-data",
					re: /dataToReturn\s*=\s*(\{[\s\S]*?\});/
				},
				{
					sig: "ImageBlockBTF",
					re: /jQuery\.parseJSON\(\s*(['"])((?:\\.|(?!\1).)*?)\1\s*\)/
				},
				{
					sig: "ImageBlockATF",
					re: /P\.when\('A'\)\.register\("ImageBlockATF",\s*function\(A\)\{\s*var data\s*=\s*(\{[\s\S]*?\});/
				}
			];
			const found = [
				null,
				null,
				null,
				null
			];
			document.querySelectorAll("script").forEach((script) => {
				const txt = script.textContent;
				if (!txt) return;
				PATTERNS.forEach((pat, idx) => {
					if (found[idx]) return;
					if (pat.sig && !txt.includes(pat.sig)) return;
					const match = txt.match(pat.re);
					if (!match) return;
					const raw = match[2] !== void 0 ? match[2] : match[1];
					if (!raw) return;
					try {
						found[idx] = _parseWindowJson(raw);
					} catch (_) {}
				});
			});
			const [jqueryData, variationData, btfData, imageData] = found;
			return {
				jqueryData: jqueryData || {},
				variationData,
				imageData: imageData || {},
				btfData: btfData || {}
			};
		}
		function sleep(ms) {
			return new Promise((r) => setTimeout(r, ms));
		}
		function _cleanPriceText(str) {
			if (!str) return null;
			let decoded = str.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
			decoded = decoded.replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
			const match = decoded.match(/(A\$|C\$|R\$|\$|£|€|¥|₹)\s*(\d[\d.,\s]*\d|\d)|(\d[\d.,\s]*\d|\d)\s*(A\$|C\$|R\$|\$|£|€|¥|₹)/);
			if (match) {
				let rawNum = "";
				let sym = "$";
				if (match[2]) {
					rawNum = match[2].trim();
					sym = match[1];
				} else if (match[3]) {
					rawNum = match[3].trim();
					sym = match[4];
				}
				rawNum = rawNum.replace(/\s/g, "");
				let decimalSep = ".";
				const lastComma = rawNum.lastIndexOf(",");
				const lastDot = rawNum.lastIndexOf(".");
				if (lastComma !== -1 && lastDot !== -1) decimalSep = lastComma > lastDot ? "," : ".";
				else if (lastComma !== -1) if (rawNum.length - lastComma === 4) decimalSep = ".";
				else decimalSep = ",";
				else if (lastDot !== -1) if (rawNum.length - lastDot === 4) decimalSep = ",";
				else decimalSep = ".";
				let priceStr = "";
				for (let i = 0; i < rawNum.length; i++) {
					const ch = rawNum[i];
					if (ch >= "0" && ch <= "9") priceStr += ch;
					else if (ch === decimalSep) priceStr += ".";
				}
				const price = parseFloat(priceStr);
				if (price > 0) return {
					price,
					symbol: sym
				};
			}
			return null;
		}
		function twisterPlusEntryFor(asin) {
			try {
				const el = document.querySelector(".twister-plus-buying-options-price-data");
				if (!el || !el.textContent) return null;
				const offers = JSON.parse(el.textContent)?.desktop_buybox_group_1;
				if (!Array.isArray(offers)) return null;
				return offers.find((entry) => entry && entry.asin && entry.asin.toUpperCase() === String(asin).toUpperCase()) || null;
			} catch (_) {
				return null;
			}
		}
		function getBuyboxFromDom(targetAsin) {
			const el = document.querySelector(".twister-plus-buying-options-price-data");
			if (el && el.textContent) try {
				const priceData = JSON.parse(el.textContent);
				const offers = priceData && priceData.desktop_buybox_group_1;
				if (offers && offers.length > 0) {
					if (targetAsin) {
						const hit = offers.find((entry) => entry && entry.asin && entry.asin.toUpperCase() === String(targetAsin).toUpperCase());
						if (hit) return hit;
					}
					return offers[0];
				}
			} catch (_) {}
			const priceEls = Array.from(document.querySelectorAll([
				".priceToPay",
				".apexPriceToPay",
				"#apex_price .a-price",
				"#apex_desktop .a-price",
				"#corePrice_feature_div .a-price",
				"#corePriceDisplay_desktop_feature_div .a-price",
				"#corePrice_desktop .a-price",
				"#price_inside_buybox",
				"#priceblock_ourprice",
				"#priceblock_dealprice",
				"#priceblock_saleprice",
				"#priceblock_businessprice",
				"#newBuyBoxPrice",
				"#sns-base-price",
				"#tp_price_block_total_price_ww .a-price",
				".reinventPricePriceToPayMargin .a-price",
				".a-price .a-offscreen"
			].join(", ")));
			for (const priceEl of priceEls) {
				const sym = (priceEl.querySelector?.(".a-price-symbol")?.textContent || "$").trim();
				const parsed = _cleanPriceText(priceEl.querySelector?.(".a-offscreen")?.textContent || priceEl.textContent || "");
				if (parsed && parsed.price > 0) return {
					priceAmount: parsed.price,
					currencySymbol: parsed.symbol || sym
				};
				const whole = (priceEl.querySelector?.(".a-price-whole")?.textContent || "").replace(/[^\d]/g, "");
				const frac = (priceEl.querySelector?.(".a-price-fraction")?.textContent || "00").trim().replace(/[^\d]/g, "").slice(0, 2);
				const price = parseFloat(`${whole || 0}.${frac || "00"}`);
				if (price > 0) return {
					priceAmount: price,
					currencySymbol: sym
				};
			}
			return null;
		}
		/** Largest quantity the page offers, used as the stock estimate; 1 when there is no picker. */
		function getQuantityFromDom() {
			const sel = document.querySelector("select[name=\"quantity\"]");
			if (!sel) return 1;
			const opts = Array.from(sel.querySelectorAll("option"));
			if (!opts.length) return 1;
			return parseInt(opts[opts.length - 1].value) || 1;
		}
		/** Short fingerprint of the visible price, used to notice when it changes. */
		function buyboxSignature() {
			const buybox = getBuyboxFromDom();
			return buybox ? `${buybox.priceAmount}|${buybox.currencySymbol || ""}` : "";
		}
		async function waitForBuyboxSettle(prevSig, maxMs) {
			maxMs = maxMs || 1500;
			const priceRoot = document.querySelector("#corePrice_feature_div, #corePriceDisplay_desktop_feature_div, #apex_desktop, #ppd") || document.body;
			let mutated = false;
			const priceObserver = new MutationObserver(() => {
				mutated = true;
			});
			try {
				priceObserver.observe(priceRoot, {
					subtree: true,
					childList: true,
					characterData: true
				});
			} catch (_) {}
			const start = Date.now();
			let last = buyboxSignature();
			let stable = 0;
			while (Date.now() - start < maxMs) {
				await sleep(75);
				const sig = buyboxSignature();
				if (sig === last && sig !== "") {
					stable++;
					if (stable >= 2 && (sig !== prevSig || mutated)) break;
					if (stable >= 5) break;
				} else {
					stable = 0;
					last = sig;
				}
			}
			priceObserver.disconnect();
		}
		function currencyForHost(host) {
			const hostname = String(host || "").toLowerCase();
			if (/(^|\.)amazon\.ca$/.test(hostname)) return "CAD";
			if (/(^|\.)amazon\.com\.au$/.test(hostname)) return "AUD";
			if (/(^|\.)amazon\.co\.uk$/.test(hostname)) return "GBP";
			if (/(^|\.)amazon\.de$/.test(hostname)) return "EUR";
			return "USD";
		}
		function resolveCurrency(sym) {
			if (/^[A-Z]{3}$/.test(sym || "")) return sym;
			let host = "";
			try {
				host = location.hostname || location.host || "";
			} catch (_) {}
			const hostCurrency = currencyForHost(host);
			if (!sym || sym === "$") return hostCurrency;
			return {
				"£": "GBP",
				"€": "EUR",
				"¥": "JPY",
				"A$": "AUD",
				"C$": "CAD",
				"₹": "INR",
				"R$": "BRL"
			}[sym] || hostCurrency;
		}
		function variantPrice({ matched, bb, hit }) {
			const own = matched ? bb : hit;
			if (own && own.priceAmount > 0) return {
				price: own.priceAmount,
				currency: resolveCurrency(own.currencySymbol),
				priceVerified: true
			};
			return {
				price: null,
				currency: resolveCurrency(""),
				priceVerified: false
			};
		}
		function baseFromVariants(variants) {
			const priced = (variants || []).filter((variant) => variant && variant.priceVerified !== false && variant.price > 0);
			const selected = priced.find((variant) => variant.quantity > 0) || priced[0];
			if (!selected) return {
				price: 0,
				currency: resolveCurrency(""),
				quantity: 0
			};
			return {
				price: selected.price,
				currency: resolveCurrency(selected.currency),
				quantity: selected.quantity
			};
		}
		function checkStock() {
			const el = document.querySelector("#availability");
			if (!el) return true;
			const txt = (el.querySelector("span") || el).innerText.toLowerCase().replace(/\s+/g, " ").trim();
			if (!txt) return true;
			return [
				/^in stock/,
				/^only \d+ left in stock/,
				/^available to ship/,
				/^usually ships within/,
				/^auf lager/,
				/^nur noch \d+ auf lager/,
				/^versandfertig in/,
				/^en stock/,
				/^solo quedan? \d+ en stock/,
				/^op voorraad/,
				/^nog maar \d+ op voorraad/,
				/^il ne reste plus que \d+/,
				/^disponibilit/
			].some((pattern) => pattern.test(txt));
		}
		function decodeText(str) {
			if (!str) return "";
			const ents = {
				"&amp;": "&",
				"&lt;": "<",
				"&gt;": ">",
				"&quot;": "\"",
				"&apos;": "'",
				"&#39;": "'",
				"&nbsp;": " "
			};
			let out = str.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
			out = out.replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
			out = out.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
			out = out.replace(/&(?:#(?:x[0-9a-fA-F]+|\d+)|[a-zA-Z]+);/gi, (entity) => ents[entity.toLowerCase()] ?? entity);
			return out;
		}
		function normalizeBrandText(text) {
			const brand = decodeText(String(text || "")).replace(/\s+/g, " ").replace(/^Brand\s*:\s*/i, "").replace(/^Visit\s+the\s+/i, "").replace(/^Shop\s+the\s+/i, "").replace(/\s+Store$/i, "").trim();
			return /^(store|brand)$/i.test(brand) ? "" : brand;
		}
		async function getVariations(windowData, minQty, allowLowQty) {
			const { variationData: twister, jqueryData: pageData } = windowData;
			minQty = minQty || 0;
			if (twister && !twister.asinToDimensionIndexMap && twister.dimensionToAsinMap) {
				twister.asinToDimensionIndexMap = {};
				Object.keys(twister.dimensionToAsinMap).forEach((dimKey) => {
					twister.asinToDimensionIndexMap[twister.dimensionToAsinMap[dimKey]] = dimKey.split("_").map(Number);
				});
			}
			if (!(twister && Object.keys(twister.asinToDimensionIndexMap || {}).length > 1)) {
				const buybox = getBuyboxFromDom();
				const qty = getQuantityFromDom() || 0;
				if (!buybox) throw new Error("Cannot find buybox");
				return [{
					attrs: {},
					price: buybox.priceAmount,
					priceVerified: true,
					currency: resolveCurrency(buybox.currencySymbol),
					quantity: qty,
					imgProp: void 0,
					img: void 0
				}];
			}
			const results = [];
			const dimLabels = twister.dimensions.map((dim) => twister.variationDisplayLabels[dim] || dim);
			const varContainers = Array.from(document.querySelectorAll("div[id*=\"variation_\"]"));
			const optionsByContainer = [];
			const dimKeyByContainer = {};
			varContainers.forEach((container, containerIdx) => {
				const selectOpts = Array.from(container.querySelectorAll("option")).filter((opt) => !(opt.getAttribute("data-a-id") || "").includes("-1")).map((opt) => "#" + opt.getAttribute("data-a-id"));
				const liEls = Array.from(container.querySelectorAll("li"));
				optionsByContainer[containerIdx] = [...selectOpts, ...liEls];
			});
			document.querySelectorAll("div[id*=\"inline-twister-expander-content\"]").forEach((el, containerIdx) => {
				if (!optionsByContainer[containerIdx]) {
					optionsByContainer[containerIdx] = Array.from(el.querySelectorAll("li"));
					const suffix = el.id.replace("inline-twister-expander-content-", "");
					if (suffix) dimKeyByContainer[containerIdx] = suffix;
				}
			});
			const originalAsin = document.querySelector("input#asin, input#ASIN")?.value || window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || "";
			/** Clicks the option for each dimension so the page switches to this ASIN. */
			async function selectVariant(asin) {
				const dimIndices = twister.asinToDimensionIndexMap[asin];
				if (!dimIndices) return;
				for (let containerIdx = 0; containerIdx < dimIndices.length; containerIdx++) try {
					const remappedDimKey = dimKeyByContainer[containerIdx];
					const remappedDimIdx = remappedDimKey ? twister.dimensions.findIndex((dim) => dim === remappedDimKey) : -1;
					if (remappedDimIdx < 0 && optionsByContainer[containerIdx] === void 0) continue;
					const optIdx = dimIndices[remappedDimIdx >= 0 ? remappedDimIdx : containerIdx];
					const optionsForDim = optionsByContainer[containerIdx];
					if (!optionsForDim) continue;
					const optEntry = optionsForDim[optIdx];
					if (!optEntry) continue;
					const container = varContainers[containerIdx];
					if (typeof optEntry === "string") {
						if (container && container.querySelectorAll("option").length > 0) {
							let optEl = document.querySelector(optEntry);
							let dropTries = 0;
							while (!optEl && dropTries++ < 40) {
								const dropBtn = container && container.querySelector("span[data-action=\"a-dropdown-button\"]");
								if (dropBtn) dropBtn.click();
								await sleep(50);
								optEl = document.querySelector(optEntry);
							}
							if (optEl) optEl.click();
						}
					} else {
						const el = optEntry;
						const btn = el.querySelector("button");
						if (btn) btn.click();
						else {
							const inp = el.querySelector("input");
							if (inp) inp.click();
							else el.querySelector("a")?.click();
						}
					}
					await sleep(50);
				} catch (_) {}
			}
			const colorImages = pageData.colorImages || {};
			const dims = twister.dimensions;
			const visualDimIndices = (pageData.visualDimensions || []).map((visualDim) => dims.findIndex((dim) => dim === visualDim)).filter((dimIdx) => dimIdx >= 0);
			const canClick = varContainers.length > 0;
			if (!canClick) console.log("[SS Scraper] inline twister page — skipping variant clicks (navigation risk)");
			for (const asin in twister.dimensionValuesDisplayData) try {
				let priced = variantPrice({
					matched: false,
					hit: null
				});
				let quantity = 0;
				try {
					const alreadySelected = (document.querySelector("input#ASIN, input#asin")?.value || "").toUpperCase() === asin.toUpperCase();
					const prevSig = buyboxSignature();
					if (!alreadySelected && canClick) await selectVariant(asin);
					let matched = alreadySelected;
					let retries = 0;
					while (!matched && canClick && retries++ < 10) {
						const currentAsin = document.querySelector("input#ASIN, input#asin")?.value;
						if (currentAsin && currentAsin.toUpperCase() === asin.toUpperCase()) {
							matched = true;
							break;
						}
						await sleep(100);
					}
					const isAvailable = checkStock();
					if (matched) {
						if (!alreadySelected) await waitForBuyboxSettle(prevSig);
						priced = variantPrice({
							matched: true,
							bb: getBuyboxFromDom(asin)
						});
						quantity = isAvailable ? getQuantityFromDom() || 1 : 0;
					} else {
						console.warn(`[SS Scraper] ASIN never selected: ${asin} — using per-ASIN data or leaving unpriced`);
						priced = variantPrice({
							matched: false,
							hit: twisterPlusEntryFor(asin)
						});
						quantity = !isAvailable ? 0 : priced.priceVerified ? getQuantityFromDom() || 1 : 1;
					}
				} catch (_) {}
				const { price, currency, priceVerified } = priced;
				const displayData = twister.dimensionValuesDisplayData[asin];
				const attrs = {};
				if (Array.isArray(displayData)) displayData.forEach((val, dimIdx) => {
					if (dimLabels[dimIdx]) attrs[dimLabels[dimIdx]] = { productName: val };
				});
				let colorKey = "";
				visualDimIndices.forEach((dimIdx) => {
					const label = dimLabels[dimIdx];
					const attrVal = label && attrs[label];
					if (attrVal) colorKey += attrVal.productName + " ";
				});
				colorKey = colorKey.trimEnd().replaceAll("/", "\\/");
				let img, imgProp;
				const colorImagesLower = Object.fromEntries(Object.entries(colorImages).map(([color, colorSet]) => [color.toLowerCase(), colorSet]));
				const ciKey = colorImagesLower[colorKey.toLowerCase()] ? colorKey.toLowerCase() : Object.keys(colorImagesLower).find((color) => color.startsWith(colorKey.split(" ")[0].toLowerCase()) || colorKey.toLowerCase().startsWith(color.split(" ")[0]));
				if (ciKey && colorImagesLower[ciKey]) {
					const firstImage = colorImagesLower[ciKey][0];
					img = firstImage && (firstImage.hiRes || firstImage.large || firstImage.thumb || null);
					imgProp = dimLabels[visualDimIndices[visualDimIndices.length - 1]];
				}
				if (!img) console.warn("[SS Scraper] No img for ASIN", asin, "colorKey:", colorKey, "available keys:", Object.keys(colorImages).slice(0, 5));
				results.push({
					attrs,
					price,
					priceVerified,
					currency,
					quantity,
					img,
					imgProp,
					supplierVariantId: asin
				});
			} catch (asinErr) {
				console.warn("[SS Scraper] Skipped ASIN", asin, ":", asinErr.message);
			}
			if (originalAsin && canClick) try {
				await selectVariant(originalAsin);
			} catch (_) {}
			const qualified = results.filter((variant) => (variant.quantity || 0) >= minQty);
			if (qualified.length === 0) {
				if (results.length > 0) {
					if (allowLowQty) return results;
					throw new Error("This product is low on quantity");
				}
				throw new Error("Zero variations found");
			}
			return qualified;
		}
		function getImages(windowData) {
			const { imageData, jqueryData: pageData } = windowData;
			const seen = /* @__PURE__ */ new Set();
			const images = [];
			function push(url) {
				if (url && !seen.has(url)) {
					seen.add(url);
					images.push(url);
				}
			}
			const colorImages = imageData && imageData.colorImages;
			if (colorImages && Array.isArray(colorImages.initial)) colorImages.initial.filter((img) => img.hiRes).forEach((img) => push(img.hiRes));
			if (pageData && pageData.colorImages) Object.keys(pageData.colorImages).forEach((key) => {
				const arr = pageData.colorImages[key];
				if (Array.isArray(arr) && arr[0] && arr[0].hiRes) push(arr[0].hiRes);
			});
			if (images.length === 0) {
				document.querySelectorAll("#altImages li img, #imageBlock img").forEach((img) => {
					let src = img.getAttribute("data-old-hires") || img.src || "";
					if (!src || src.includes("transparent-pixel") || src.includes("base64")) return;
					push(src.replace(/\._[A-Z0-9,_]+_\./g, "."));
				});
				const landing = document.querySelector("#landingImage, #imgBlkFront");
				if (landing) {
					const src = landing.getAttribute("data-old-hires") || landing.src || "";
					if (src && !seen.has(src)) images.unshift(src);
				}
			}
			return images;
		}
		function getImagesSingle(windowData) {
			const { imageData } = windowData;
			const seen = /* @__PURE__ */ new Set();
			const images = [];
			function push(url) {
				if (url && !seen.has(url)) {
					seen.add(url);
					images.push(url);
				}
			}
			const colorImages = imageData && imageData.colorImages;
			if (colorImages && Array.isArray(colorImages.initial)) {
				colorImages.initial.filter((img) => img.hiRes).forEach((img) => push(img.hiRes));
				if (images.length === 0) colorImages.initial.forEach((img) => push(img.large || img.thumb || null));
			}
			if (images.length === 0) {
				document.querySelectorAll("#altImages li img, #imageBlock img").forEach((img) => {
					let src = img.getAttribute("data-old-hires") || img.src || "";
					if (!src || src.includes("transparent-pixel") || src.includes("base64")) return;
					push(src.replace(/\._[A-Z0-9,_]+_\./g, "."));
				});
				const landing = document.querySelector("#landingImage, #imgBlkFront");
				if (landing) {
					const src = landing.getAttribute("data-old-hires") || landing.src || "";
					if (src && !seen.has(src)) images.unshift(src);
				}
			}
			return images;
		}
		async function scrapeSingleProduct() {
			if (document.querySelector("form[action*=\"validateCaptcha\"]") || document.body && document.body.innerText.includes("Type the characters you see in this image")) throw new Error("Amazon CAPTCHA detected — please solve it and try again");
			const windowData = getWindowScriptData();
			const { variationData, jqueryData } = windowData;
			const currentAsin = document.querySelector("input#ASIN, input#asin")?.value || window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || "";
			const parentAsin = variationData && (variationData.parentAsin || currentAsin) || jqueryData && jqueryData.parentAsin || currentAsin;
			const title = decodeText((jqueryData && jqueryData.title || variationData && variationData.title || document.querySelector("#productTitle")?.textContent.trim() || "").trim());
			const brandEl = document.querySelector("#bylineInfo");
			const brand = brandEl ? normalizeBrandText(brandEl.textContent) : "";
			const bulletPoints = Array.from(document.querySelectorAll("#feature-bullets li span.a-list-item")).map((el) => el.textContent.trim()).filter((t) => t.length > 5);
			const descEl = document.querySelector("#productDescription");
			const description = descEl ? descEl.textContent.trim().replace(/\s+/g, " ") : "";
			const category = Array.from(document.querySelectorAll("#wayfinding-breadcrumbs_container li a, .a-breadcrumb a")).map((el) => el.textContent.trim()).filter(Boolean).join(" > ");
			const images = getImagesSingle(windowData);
			let attrs = {};
			if (variationData && variationData.asinToDimensionIndexMap && currentAsin) {
				const dimIndices = variationData.asinToDimensionIndexMap[currentAsin];
				if (dimIndices) variationData.dimensions.forEach((dim, i) => {
					const idx = dimIndices[i];
					const label = variationData.variationDisplayLabels[dim] || dim;
					const valMap = variationData.variationValues && variationData.variationValues[dim];
					const valArr = variationData.dimensionValuesData && variationData.dimensionValuesData[dim];
					let raw = valArr ? valArr[idx] : valMap ? Object.keys(valMap)[idx] : null;
					if (raw) attrs[label] = { productName: decodeText(String(raw)) };
				});
			}
			if (Object.keys(attrs).length === 0) {
				const selColor = document.querySelector("#variation_color_name .selection, #variation_color_name .a-color-base")?.textContent?.trim();
				const selSize = document.querySelector("#variation_size_name .selection, #variation_size_name .a-color-base")?.textContent?.trim();
				if (selColor) attrs["Color"] = { productName: selColor };
				if (selSize) attrs["Size"] = { productName: selSize };
			}
			const buybox = getBuyboxFromDom();
			const price = buybox ? buybox.priceAmount : 0;
			const currency = buybox ? resolveCurrency(buybox.currencySymbol || "$") : "USD";
			const quantity = getQuantityFromDom() || 0;
			const inStock = checkStock();
			const specs = {};
			document.querySelectorAll("#productOverview_feature_div tr, #productDetails_expanderTables_depthLeftSections tr, #productDetails_techSpec_section_1 tr").forEach((row) => {
				const key = row.querySelector("th, .a-col-left")?.textContent.trim();
				const val = row.querySelector("td, .a-col-right")?.textContent.trim();
				if (key && val && !["Customer Reviews", "Best Sellers Rank"].includes(key)) specs[key] = val;
			});
			const selectedVariant = {
				attrs,
				price,
				currency,
				quantity,
				img: images[0] || null,
				imgProp: void 0,
				supplierVariantId: currentAsin
			};
			console.log("[SS Single] mode: single");
			console.log("[SS Single] currentAsin:", currentAsin);
			console.log("[SS Single] attrs:", attrs);
			console.log("[SS Single] imageCount:", images.length);
			console.log("[SS Single] images[0]:", images[0] || null);
			return {
				asin: currentAsin,
				parentAsin,
				title,
				brand,
				price,
				currency,
				quantity,
				marketplace: "amazon",
				url: window.location.href,
				images,
				bulletPoints,
				description,
				category,
				specs,
				inStock,
				variants: [selectedVariant],
				hasVariants: false,
				isSingleMode: true,
				scrapedAt: Date.now()
			};
		}
		async function scrapeProductWithVariants(options) {
			options = options || {};
			const minQty = options.minQty || 0;
			const allowLowQty = options.allowLowQty || false;
			if (document.querySelector("form[action*=\"validateCaptcha\"]") || document.body && document.body.innerText.includes("Type the characters you see in this image")) throw new Error("Amazon CAPTCHA detected — please solve it and try again");
			const windowData = getWindowScriptData();
			const { variationData, jqueryData } = windowData;
			const asin = document.querySelector("input#asin")?.value || window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || "";
			const parentAsin = variationData && (variationData.parentAsin || asin) || jqueryData && jqueryData.parentAsin || asin;
			const title = decodeText((jqueryData && jqueryData.title || variationData && variationData.title || document.querySelector("#productTitle")?.textContent.trim() || "").trim());
			const brandEl = document.querySelector("#bylineInfo");
			const brand = brandEl ? normalizeBrandText(brandEl.textContent) : "";
			const bulletPoints = Array.from(document.querySelectorAll("#feature-bullets li span.a-list-item")).map((el) => el.textContent.trim()).filter((t) => t.length > 5);
			const descEl = document.querySelector("#productDescription");
			const description = descEl ? descEl.textContent.trim().replace(/\s+/g, " ") : "";
			const category = Array.from(document.querySelectorAll("#wayfinding-breadcrumbs_container li a, .a-breadcrumb a")).map((el) => el.textContent.trim()).filter(Boolean).join(" > ");
			const images = getImages(windowData);
			const inStock = checkStock();
			const specs = {};
			document.querySelectorAll("#productOverview_feature_div tr, #productDetails_expanderTables_depthLeftSections tr, #productDetails_techSpec_section_1 tr").forEach((row) => {
				const key = row.querySelector("th, .a-col-left")?.textContent.trim();
				const val = row.querySelector("td, .a-col-right")?.textContent.trim();
				if (key && val && !["Customer Reviews", "Best Sellers Rank"].includes(key)) specs[key] = val;
			});
			const variants = await getVariations(windowData, minQty, allowLowQty);
			const base = baseFromVariants(variants);
			return {
				asin,
				parentAsin,
				title,
				brand,
				price: base.price,
				currency: base.currency,
				quantity: base.quantity,
				marketplace: "amazon",
				url: window.location.href,
				images,
				bulletPoints,
				description,
				category,
				specs,
				inStock,
				variants,
				hasVariants: variants.length > 1,
				scrapedAt: Date.now()
			};
		}
		window.SsAmazonVariantScraper = {
			scrapeProductWithVariants,
			scrapeSingleProduct
		};
		window.SsAmazonVariantScraper._internals = {
			_fixQuotes,
			_robustParse,
			_removeKey,
			_balanceBraces,
			_prepareJson,
			_parseWindowJson,
			_cleanPriceText,
			normalizeBrandText,
			_resolveCurrency: resolveCurrency,
			_variantPrice: variantPrice,
			_baseFromVariants: baseFromVariants
		};
	})();
	//#endregion
	//#region content_scripts/amazon-scraper-v2.js
	/**
	* amazon-scraper-v2.js — data-first Amazon product scraper.
	*
	* Replaces the whole-blob SuperDS JSON-repair approach with targeted,
	* brace-balanced extraction of individual twister fields, so one malformed
	* region of Amazon's inline JS can no longer wipe out variation data.
	*
	* Design rules:
	*  - Enumerate variants from embedded twister JSON (dimensionToAsinMap /
	*    dimensionValuesDisplayData / variationValues / dimensionsDisplay) BEFORE
	*    any DOM interaction — clicking is only a price/quantity enrichment tier.
	*  - Images from ImageBlockATF / colorImages inline data (hiRes > large),
	*    size modifiers stripped to resolve the largest version; DOM fallback.
	*  - Item specifics from the full set of detail tables and bullets.
	*  - Every stage guarded: a failed stage degrades, never throws out of the
	*    scraper (the two user-facing qty errors from v1 are preserved verbatim).
	*  - Output shape is byte-compatible with SsAmazonVariantScraper so all
	*    downstream code (normalize → draft → panel → adaptProduct) is untouched.
	*
	* The v1 scraper (amazon-variant-scraper.js) stays loaded; the supplier
	* adapter calls v2 first and falls back to v1 on failure.
	*/
	(function() {
		"use strict";
		/**
		* Scan a balanced {...} or [...] starting at text[startIdx]. Quote-aware for
		* both quote styles with backslash escapes. Returns the raw substring
		* including delimiters, or null.
		*/
		function _extractBalanced(text, startIdx) {
			const open = text[startIdx];
			const close = open === "{" ? "}" : open === "[" ? "]" : null;
			if (!close) return null;
			let depth = 0;
			let quote = null;
			for (let i = startIdx; i < text.length; i++) {
				const char = text[i];
				if (quote) {
					if (char === "\\") {
						i++;
						continue;
					}
					if (char === quote) quote = null;
					continue;
				}
				if (char === "\"" || char === "'") {
					quote = char;
					continue;
				}
				if (char === open) depth++;
				else if (char === close) {
					depth--;
					if (depth === 0) return text.slice(startIdx, i + 1);
				}
			}
			return null;
		}
		/**
		* Find `"key": <value>` in a JS/JSON blob and return the raw value text.
		* Accepts double-quoted, single-quoted, or bare keys. Objects/arrays are
		* balance-scanned; strings and primitives are taken to the next delimiter.
		*/
		function _extractKeyedValue(text, key) {
			const keyPattern = new RegExp("[\"']?" + key + "[\"']?\\s*:", "g");
			let keyMatch;
			while ((keyMatch = keyPattern.exec(text)) !== null) {
				const before = text[keyMatch.index - 1];
				if (before && /[A-Za-z0-9_$]/.test(before)) continue;
				let i = keyMatch.index + keyMatch[0].length;
				while (i < text.length && /\s/.test(text[i])) i++;
				const firstChar = text[i];
				if (firstChar === "{" || firstChar === "[") return _extractBalanced(text, i);
				if (firstChar === "\"" || firstChar === "'") {
					let j = i + 1;
					while (j < text.length) {
						if (text[j] === "\\") {
							j += 2;
							continue;
						}
						if (text[j] === firstChar) return text.slice(i, j + 1);
						j++;
					}
					return null;
				}
				let j = i;
				while (j < text.length && /[^,}\]\s]/.test(text[j])) j++;
				return text.slice(i, j) || null;
			}
			return null;
		}
		/** Parse a raw fragment as JSON; tolerate single-quoted strings as fallback. */
		function _parseFragment(raw) {
			if (raw == null) return null;
			try {
				return JSON.parse(raw);
			} catch (_) {}
			try {
				const SENT = String.fromCharCode(1);
				const swapped = raw.replace(/\\'/g, SENT).replace(/"/g, "\\\"").replace(/'/g, "\"").split(SENT).join("'");
				return JSON.parse(swapped);
			} catch (_) {
				return null;
			}
		}
		/**
		* Strip Amazon image size modifiers (e.g. `._AC_SX522_.` / `._SL1500_.`)
		* so the URL resolves to the original, largest asset.
		*/
		function _stripSizeModifier(url) {
			if (typeof url !== "string") return url;
			return url.replace(/\._[^/.]*_\./g, ".");
		}
		/**
		* Extract a colorImages-style map from raw inline JS without parsing the
		* whole blob: balance-scan the object, then per color key balance-scan its
		* image array and regex out hiRes/large/thumb URLs. Survives apostrophes in
		* color names and malformed sibling fields.
		* @returns {Object<string, Array<{hiRes:?string, large:?string, thumb:?string}>>}
		*/
		function _extractColorImages(text) {
			const out = {};
			const raw = _extractKeyedValue(text, "colorImages");
			if (!raw || raw[0] !== "{") return out;
			let i = 1;
			while (i < raw.length - 1) {
				while (i < raw.length && raw[i] !== "\"" && raw[i] !== "'" && raw[i] !== "}") i++;
				if (i >= raw.length || raw[i] === "}") break;
				const quoteChar = raw[i];
				let j = i + 1;
				while (j < raw.length) {
					if (raw[j] === "\\") {
						j += 2;
						continue;
					}
					if (raw[j] === quoteChar) break;
					j++;
				}
				const key = raw.slice(i + 1, j).replace(/\\(['"])/g, "$1");
				i = j + 1;
				while (i < raw.length && raw[i] !== "[" && raw[i] !== "{" && raw[i] !== "," && raw[i] !== "}") i++;
				if (raw[i] === "[" || raw[i] === "{") {
					const valRaw = _extractBalanced(raw, i);
					if (valRaw) {
						const imgs = [];
						const entryRe = /["'](hiRes|large|thumb)["']\s*:\s*["'](https:[^"']+)["']/g;
						let cur = {};
						let fieldMatch;
						while ((fieldMatch = entryRe.exec(valRaw)) !== null) {
							const [, field, url] = fieldMatch;
							if (cur[field] !== void 0) {
								imgs.push(cur);
								cur = {};
							}
							cur[field] = url.replace(/\\/g, "");
						}
						if (Object.keys(cur).length) imgs.push(cur);
						if (imgs.length) out[key] = imgs;
						i += valRaw.length;
					} else i++;
				}
			}
			return out;
		}
		/** Clean one spec key/value pair; returns null when it is junk. */
		function _cleanSpecPair(key, val) {
			const cleanKey = String(key || "").replace(/[\u200e\u200f]/g, "").replace(/\s+/g, " ").replace(/\s*:\s*$/, "").trim();
			const cleanValue = String(val || "").replace(/[\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
			if (!cleanKey || !cleanValue) return null;
			if (/^(customer reviews|best sellers rank|asin|date first available)$/i.test(cleanKey)) return null;
			if (cleanValue.length > 500) return null;
			return [cleanKey, cleanValue];
		}
		/** Text of every script on the page, one entry per script. */
		function _scriptsText() {
			let all = [];
			try {
				document.querySelectorAll("script").forEach((script) => {
					if (script.textContent) all.push(script.textContent);
				});
			} catch (_) {}
			return all;
		}
		function _findScript(texts, marker) {
			for (const text of texts) if (text.includes(marker)) return text;
			return null;
		}
		/**
		* Pull the twister fields v2 needs, each independently. Missing fields stay
		* null — a parse failure on one cannot take down the others.
		*/
		function _parseTwisterFields(twisterText) {
			const get = (key) => _parseFragment(_extractKeyedValue(twisterText, key));
			const fields = {
				dimensionToAsinMap: get("dimensionToAsinMap"),
				dimensionValuesDisplayData: get("dimensionValuesDisplayData"),
				dimensionValuesData: get("dimensionValuesData"),
				variationValues: get("variationValues"),
				dimensions: get("dimensions"),
				dimensionsDisplay: get("dimensionsDisplay"),
				variationDisplayLabels: get("variationDisplayLabels"),
				visualDimensions: get("visualDimensions"),
				parentAsin: (() => {
					const parsed = _parseFragment(_extractKeyedValue(twisterText, "parentAsin"));
					return typeof parsed === "string" ? parsed : null;
				})()
			};
			if (fields.dimensionToAsinMap && typeof fields.dimensionToAsinMap === "object") {
				const inv = {};
				for (const dimKey of Object.keys(fields.dimensionToAsinMap)) inv[fields.dimensionToAsinMap[dimKey]] = dimKey.split("_").map(Number);
				fields.asinToDimensionIndexMap = inv;
			} else fields.asinToDimensionIndexMap = null;
			return fields;
		}
		/** Reads "$1,299.00", "1.299,00 €" and similar into { price, symbol }; null when there is no price. */
		function _cleanPriceText(str) {
			if (!str) return null;
			let decoded = str.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
			decoded = decoded.replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
			const match = decoded.match(/(A\$|C\$|R\$|\$|£|€|¥|₹)\s*(\d[\d.,\s]*\d|\d)|(\d[\d.,\s]*\d|\d)\s*(A\$|C\$|R\$|\$|£|€|¥|₹)/);
			if (match) {
				let rawNum = "";
				let sym = "$";
				if (match[2]) {
					rawNum = match[2].trim();
					sym = match[1];
				} else if (match[3]) {
					rawNum = match[3].trim();
					sym = match[4];
				}
				rawNum = rawNum.replace(/\s/g, "");
				let decimalSep = ".";
				const lastComma = rawNum.lastIndexOf(",");
				const lastDot = rawNum.lastIndexOf(".");
				if (lastComma !== -1 && lastDot !== -1) decimalSep = lastComma > lastDot ? "," : ".";
				else if (lastComma !== -1) if (rawNum.length - lastComma === 4) decimalSep = ".";
				else decimalSep = ",";
				else if (lastDot !== -1) if (rawNum.length - lastDot === 4) decimalSep = ",";
				else decimalSep = ".";
				let priceStr = "";
				for (let i = 0; i < rawNum.length; i++) {
					const ch = rawNum[i];
					if (ch >= "0" && ch <= "9") priceStr += ch;
					else if (ch === decimalSep) priceStr += ".";
				}
				const price = parseFloat(priceStr);
				if (price > 0) return {
					price,
					symbol: sym
				};
			}
			return null;
		}
		function _isNonPayablePrice(priceEl) {
			try {
				const cls = " " + (priceEl.className && typeof priceEl.className === "string" ? priceEl.className : "") + " ";
				const isToPay = cls.includes(" priceToPay ") || cls.includes(" apexPriceToPay ");
				if (priceEl.getAttribute && priceEl.getAttribute("data-a-strike") === "true") return true;
				if (cls.includes(" a-text-price ") && !isToPay) return true;
				if (priceEl.closest && priceEl.closest(".basisPrice, .pricePerUnit, [data-a-strike=\"true\"], #listPrice, .a-text-strike")) return true;
			} catch (_) {}
			return false;
		}
		/** The price the buyer pays: Amazon's own price JSON first, then the visible price blocks. */
		function _getBuyboxFromDom(targetAsin, root) {
			root = root || document;
			try {
				const el = root.querySelector(".twister-plus-buying-options-price-data");
				if (el && el.textContent) try {
					const priceData = JSON.parse(el.textContent);
					const offers = priceData && priceData.desktop_buybox_group_1;
					if (offers && offers.length > 0) {
						if (targetAsin) {
							const hit = offers.find((entry) => entry && entry.asin && entry.asin.toUpperCase() === targetAsin.toUpperCase());
							if (hit) return hit;
						}
						return offers[0];
					}
				} catch (_) {}
				const BUYBOX_ROOTS = "#corePrice_feature_div, #corePriceDisplay_desktop_feature_div, #corePrice_desktop, #apex_desktop, #apex_price, #buybox, #desktop_buybox, #tp_price_block_total_price_ww";
				for (const selector of [
					".priceToPay",
					".apexPriceToPay",
					"#price_inside_buybox",
					"#priceblock_dealprice",
					"#priceblock_saleprice",
					"#priceblock_ourprice",
					"#priceblock_businessprice",
					"#newBuyBoxPrice",
					"#sns-base-price",
					".reinventPricePriceToPayMargin .a-price",
					"#tp_price_block_total_price_ww .a-price",
					"#apex_price .a-price",
					"#apex_desktop .a-price",
					"#corePrice_feature_div .a-price",
					"#corePriceDisplay_desktop_feature_div .a-price",
					"#corePrice_desktop .a-price",
					".a-price"
				]) {
					let priceEls = [];
					try {
						priceEls = Array.from(root.querySelectorAll(selector));
					} catch (_) {
						continue;
					}
					for (const priceEl of priceEls) {
						if (_isNonPayablePrice(priceEl)) continue;
						if (selector === ".a-price" && !(priceEl.closest && priceEl.closest(BUYBOX_ROOTS))) continue;
						const sym = (priceEl.querySelector?.(".a-price-symbol")?.textContent || "$").trim();
						const parsed = _cleanPriceText(priceEl.querySelector?.(".a-offscreen")?.textContent || priceEl.textContent || "");
						if (parsed && parsed.price > 0) return {
							priceAmount: parsed.price,
							currencySymbol: parsed.symbol || sym
						};
						const whole = (priceEl.querySelector?.(".a-price-whole")?.textContent || "").replace(/[^\d]/g, "");
						const frac = (priceEl.querySelector?.(".a-price-fraction")?.textContent || "00").trim().replace(/[^\d]/g, "").slice(0, 2);
						const price = parseFloat(`${whole || 0}.${frac || "00"}`);
						if (price > 0) return {
							priceAmount: price,
							currencySymbol: sym
						};
					}
				}
			} catch (_) {}
			return null;
		}
		/** Largest quantity the page offers, used as the stock estimate; 1 when there is no picker. */
		function _getQuantityFromDom(root) {
			try {
				const sel = (root || document).querySelector("select[name=\"quantity\"]");
				if (!sel) return 1;
				const opts = Array.from(sel.querySelectorAll("option"));
				if (!opts.length) return 1;
				return parseInt(opts[opts.length - 1].value) || 1;
			} catch (_) {
				return 1;
			}
		}
		function _currencyForHost(host) {
			const hostname = String(host || "").toLowerCase();
			if (/(^|\.)amazon\.ca$/.test(hostname)) return "CAD";
			if (/(^|\.)amazon\.com\.au$/.test(hostname)) return "AUD";
			if (/(^|\.)amazon\.co\.uk$/.test(hostname)) return "GBP";
			if (/(^|\.)amazon\.de$/.test(hostname)) return "EUR";
			return "USD";
		}
		/** Currency code for a symbol; a bare "$" or an unknown symbol uses the storefront's currency. */
		function _resolveCurrency(sym) {
			let host = "";
			try {
				host = location.hostname || location.host || "";
			} catch (_) {}
			const hostCurrency = _currencyForHost(host);
			if (!sym || sym === "$") return hostCurrency;
			return {
				"£": "GBP",
				"€": "EUR",
				"¥": "JPY",
				"A$": "AUD",
				"C$": "CAD",
				"₹": "INR",
				"R$": "BRL"
			}[sym] || hostCurrency;
		}
		/**
		* Supplier-side shipping charge from the delivery message.
		* "FREE delivery ..." -> 0, "$6.99 delivery ..." -> 6.99, unknown -> null
		* (null means "not stated" — callers must not treat it as free).
		*/
		function _parseShippingCost(text) {
			const message = String(text || "").replace(/\s+/g, " ");
			if (!message) return null;
			const paid = message.match(/(?:A\$|C\$|\$|£|€)\s*(\d+(?:[.,]\d{1,2})?)\s*(?:delivery|shipping)/i);
			if (paid) {
				const cost = parseFloat(paid[1].replace(",", "."));
				return cost >= 0 ? cost : null;
			}
			if (/\bfree\b[^.]{0,40}\b(delivery|shipping)\b/i.test(message)) return 0;
			return null;
		}
		/** True when the page says the item can be bought, or says nothing about stock. */
		function _checkStock(root) {
			try {
				const el = (root || document).querySelector("#availability");
				if (!el) return true;
				const txt = (el.querySelector("span") || el).innerText.toLowerCase().replace(/\s+/g, " ").trim();
				if (!txt) return true;
				return [
					/^in stock/,
					/^only \d+ left in stock/,
					/^available to ship/,
					/^usually ships within/,
					/^auf lager/,
					/^nur noch \d+ auf lager/,
					/^versandfertig in/,
					/^en stock/,
					/^solo quedan? \d+ en stock/,
					/^op voorraad/,
					/^nog maar \d+ op voorraad/,
					/^il ne reste plus que \d+/,
					/^disponibilit/
				].some((pattern) => pattern.test(txt));
			} catch (_) {
				return true;
			}
		}
		function _decodeText(str) {
			if (!str) return "";
			const ents = {
				"&amp;": "&",
				"&lt;": "<",
				"&gt;": ">",
				"&quot;": "\"",
				"&apos;": "'",
				"&#39;": "'",
				"&nbsp;": " "
			};
			let out = str.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
			out = out.replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
			out = out.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
			out = out.replace(/&(?:#(?:x[0-9a-fA-F]+|\d+)|[a-zA-Z]+);/gi, (entity) => ents[entity.toLowerCase()] ?? entity);
			return out;
		}
		function _normalizeBrandText(text) {
			const brand = _decodeText(String(text || "")).replace(/\s+/g, " ").replace(/^Brand\s*:\s*/i, "").replace(/^Visit\s+the\s+/i, "").replace(/^Shop\s+the\s+/i, "").replace(/\s+Store$/i, "").trim();
			return /^(store|brand)$/i.test(brand) ? "" : brand;
		}
		function _getRatingReviewFromDom() {
			try {
				const ratingText = document.querySelector("#acrPopover[title], .reviewCountTextLinkedHistogram[title], .a-icon-star .a-icon-alt")?.getAttribute("title") || document.querySelector("#acrPopover .a-icon-alt, .reviewCountTextLinkedHistogram .a-icon-alt")?.textContent || "";
				const reviewText = document.querySelector("#acrCustomerReviewText")?.textContent || "";
				const ratingMatch = String(ratingText).match(/(\d+(?:[.,]\d+)?)/);
				const reviewMatch = String(reviewText).replace(/,/g, "").match(/(\d+)/);
				return {
					rating: ratingMatch ? parseFloat(ratingMatch[1].replace(",", ".")) : null,
					reviewCount: reviewMatch ? parseInt(reviewMatch[1], 10) : null
				};
			} catch (_) {
				return {
					rating: null,
					reviewCount: null
				};
			}
		}
		function _getShippingInfoDom() {
			try {
				const el = document.querySelector("#mir-layout-DELIVERY_BLOCK-slot-PRIMARY_DELIVERY_MESSAGE_LARGE, #deliveryBlockMessage, #ddmDeliveryMessage, #mir-layout-DELIVERY_BLOCK");
				return el ? _decodeText(el.textContent || "").replace(/\s+/g, " ").trim() : "";
			} catch (_) {
				return "";
			}
		}
		/**
		* Item specifics — full sweep across every detail table/bullet block Amazon
		* uses (varies by category/locale). v1 only read three selectors.
		*/
		function _collectSpecsDom() {
			const specs = {};
			const addPair = (key, val) => {
				const pair = _cleanSpecPair(key, val);
				if (pair && specs[pair[0]] === void 0) specs[pair[0]] = pair[1];
			};
			try {
				document.querySelectorAll([
					"#productOverview_feature_div tr",
					"#productDetails_techSpec_section_1 tr",
					"#productDetails_techSpec_section_2 tr",
					"#productDetails_detailBullets_sections1 tr",
					"#productDetails_expanderTables_depthLeftSections tr",
					".prodDetTable tr"
				].join(", ")).forEach((row) => {
					const key = row.querySelector("th, .a-col-left")?.textContent;
					const val = row.querySelector("td, .a-col-right")?.textContent;
					addPair(key, val);
				});
			} catch (_) {}
			try {
				document.querySelectorAll("#detailBullets_feature_div li .a-list-item").forEach((item) => {
					const bold = item.querySelector(".a-text-bold");
					if (!bold) return;
					const key = bold.textContent;
					addPair(key, item.textContent.replace(bold.textContent, ""));
				});
			} catch (_) {}
			try {
				const brand = document.querySelector("#bylineInfo");
				if (brand && specs["Brand"] === void 0) {
					const b = _decodeText(brand.textContent.trim().replace(/^(Brand:|Visit the|Store)/i, "").replace(/Store$/i, "").trim());
					if (b) specs["Brand"] = b;
				}
			} catch (_) {}
			return specs;
		}
		/** Product images: ImageBlockATF initial set (hiRes > large), DOM fallback. */
		function _collectImages(texts, colorImagesMap) {
			const seen = /* @__PURE__ */ new Set();
			const images = [];
			const push = (url) => {
				const fullSizeUrl = _stripSizeModifier(url);
				if (fullSizeUrl && !seen.has(fullSizeUrl)) {
					seen.add(fullSizeUrl);
					images.push(fullSizeUrl);
				}
			};
			try {
				const atf = _findScript(texts, "ImageBlockATF");
				if (atf) {
					const colorImages = _extractColorImages(atf);
					(colorImages.initial || colorImages[Object.keys(colorImages)[0]] || []).forEach((img) => push(img.hiRes || img.large || img.thumb));
				}
			} catch (_) {}
			try {
				Object.keys(colorImagesMap || {}).forEach((key) => {
					if (key === "initial") return;
					const first = colorImagesMap[key] && colorImagesMap[key][0];
					if (first) push(first.hiRes || first.large || first.thumb);
				});
			} catch (_) {}
			if (images.length === 0) try {
				const landing = document.querySelector("#landingImage, #imgBlkFront");
				if (landing) push(landing.getAttribute("data-old-hires") || landing.src);
				document.querySelectorAll("#altImages li img, #imageBlock img").forEach((img) => {
					const src = img.getAttribute("data-old-hires") || img.src || "";
					if (!src || src.includes("transparent-pixel") || src.includes("base64")) return;
					push(src);
				});
			} catch (_) {}
			return images;
		}
		function _detectCondition(title, byline, buyingOptionText) {
			const titleText = String(title || "");
			const bylineText = String(byline || "");
			const offerLabel = String(buyingOptionText || "");
			if (/^\s*used\b/i.test(offerLabel) || /\(\s*used\s*\)\s*$/i.test(titleText)) return "Used";
			if (/^\s*(refurbished|renewed)\b/i.test(offerLabel) || /\(\s*(renewed|refurbished|certified refurbished)(\s+premium)?\s*\)/i.test(titleText) || /\bamazon renewed\b/i.test(bylineText)) return "Refurbished";
			return "New";
		}
		function _isBotCheck(doc, url) {
			try {
				if (/\/checkpoint\/|\/errors\/validateCaptcha/i.test(String(url || ""))) return true;
				if (!doc) return false;
				if (doc.querySelector && doc.querySelector("form[action*=\"validateCaptcha\"]")) return true;
				const body = doc.body;
				const text = body ? String(body.innerText || body.textContent || "") : "";
				return /unusual browser activity|confirm you.?re human|Type the characters you see in this image/i.test(text.slice(0, 6e3));
			} catch (_) {
				return false;
			}
		}
		const BOT_CHECK_MESSAGE = "Amazon CAPTCHA detected — Amazon is asking you to confirm you are human. Complete the check on Amazon, wait a few minutes, then try again";
		function _captchaGuard() {
			let url = "";
			try {
				url = location.href || "";
			} catch (_) {}
			if (_isBotCheck(document, url)) throw new Error(BOT_CHECK_MESSAGE);
		}
		/** Fields that are the same for every variant: title, brand, text, category, rating and shipping. */
		function _baseFields() {
			const currentAsin = document.querySelector("input#ASIN, input#asin")?.value || window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || "";
			const title = _decodeText((document.querySelector("#productTitle")?.textContent || "").trim());
			const brandEl = document.querySelector("#bylineInfo");
			const brand = brandEl ? _normalizeBrandText(brandEl.textContent) : "";
			const _texts = (sel) => Array.from(document.querySelectorAll(sel)).map((el) => (el.textContent || "").replace(/\s+/g, " ").trim()).filter((line) => line.length > 5);
			let bulletPoints = _texts("#feature-bullets li span.a-list-item");
			if (bulletPoints.length === 0) bulletPoints = _texts("#productFactsDesktopExpander li span.a-list-item, #productFactsDesktop_feature_div li span.a-list-item");
			const descEl = document.querySelector("#productDescription");
			let description = descEl ? descEl.textContent.trim().replace(/\s+/g, " ") : "";
			if (!description) {
				const seen = /* @__PURE__ */ new Set();
				description = _texts("#aplus p, #aplus h3, #aplus h4, #aplus li").filter((line) => !seen.has(line) && seen.add(line)).join(" ").slice(0, 4e3);
			}
			const category = Array.from(document.querySelectorAll("#wayfinding-breadcrumbs_container li a, .a-breadcrumb a")).map((el) => el.textContent.trim()).filter(Boolean).join(" > ");
			const ratingReviews = _getRatingReviewFromDom();
			return {
				currentAsin,
				title,
				brand,
				bulletPoints,
				description,
				category,
				condition: _detectCondition(title, brandEl ? brandEl.textContent : "", (document.querySelector("#newAccordionRow_0 .a-accordion-row-a11y, #newAccordionRow_0 h5, #usedAccordionRow h5, #buybox .a-accordion-active h5")?.textContent || "").trim()),
				shippingInfo: _getShippingInfoDom(),
				shippingCost: _parseShippingCost(_getShippingInfoDom()),
				rating: ratingReviews.rating,
				reviewCount: ratingReviews.reviewCount
			};
		}
		/** Option names and values of one variant, e.g. { Color: { productName: "Red" } }. */
		function _attrsForAsin(twister, asin) {
			const attrs = {};
			const display = twister.dimensionValuesDisplayData && twister.dimensionValuesDisplayData[asin];
			const dims = Array.isArray(twister.dimensions) ? twister.dimensions : [];
			const labelFor = (dim, dimIdx) => twister.variationDisplayLabels && twister.variationDisplayLabels[dim] || Array.isArray(twister.dimensionsDisplay) && twister.dimensionsDisplay[dimIdx] || dim;
			if (Array.isArray(display)) display.forEach((val, dimIdx) => {
				const dim = dims[dimIdx];
				if (dim != null && val != null) attrs[labelFor(dim, dimIdx)] = { productName: _decodeText(String(val)) };
			});
			return attrs;
		}
		/** Pictures belonging to one variant, plus the option they vary by. */
		function _imageForVariant(twister, attrs, colorImagesMap) {
			const none = {
				img: void 0,
				images: [],
				imgProp: void 0
			};
			try {
				const dims = Array.isArray(twister.dimensions) ? twister.dimensions : [];
				const labelOf = (dim) => {
					const i = dims.indexOf(dim);
					return twister.variationDisplayLabels && twister.variationDisplayLabels[dim] || Array.isArray(twister.dimensionsDisplay) && i >= 0 && twister.dimensionsDisplay[i] || dim;
				};
				const norm = (key) => String(key).toLowerCase().replace(/\s+/g, " ").trim();
				const byKey = {};
				Object.keys(colorImagesMap || {}).forEach((color) => {
					if (color !== "initial") byKey[norm(color)] = colorImagesMap[color];
				});
				if (Object.keys(byKey).length === 0) return none;
				const parts = dims.map((dim) => ({
					dim,
					label: labelOf(dim),
					value: attrs[labelOf(dim)] && attrs[labelOf(dim)].productName
				})).filter((part) => part.value != null && String(part.value).trim() !== "");
				if (parts.length === 0) return none;
				const candidates = [];
				const declared = Array.isArray(twister.visualDimensions) ? twister.visualDimensions : [];
				if (declared.length) candidates.push(parts.filter((part) => declared.includes(part.dim)));
				const partCount = parts.length;
				const subsets = [];
				for (let mask = 1; mask < 1 << partCount; mask++) subsets.push(parts.filter((_, bit) => mask & 1 << bit));
				subsets.sort((a, b) => b.length - a.length);
				candidates.push(...subsets);
				for (const subset of candidates) {
					if (!subset.length) continue;
					const set = byKey[norm(subset.map((part) => part.value).join(" "))];
					if (!set || !set.length) continue;
					const urls = [];
					set.forEach((image) => {
						const fullSizeUrl = _stripSizeModifier(image && (image.hiRes || image.large || image.thumb));
						if (fullSizeUrl && !urls.includes(fullSizeUrl)) urls.push(fullSizeUrl);
					});
					if (!urls.length) continue;
					const colorPart = subset.find((part) => /colou?r/i.test(part.dim) || /colou?r/i.test(part.label));
					return {
						img: urls[0],
						images: urls,
						imgProp: (colorPart || subset[subset.length - 1]).label
					};
				}
				return none;
			} catch (_) {
				return none;
			}
		}
		function _sleep(ms) {
			return new Promise((r) => setTimeout(r, ms));
		}
		function _getBuyboxAndQtyFromDom(targetAsin) {
			const isAvailable = _checkStock();
			const buybox = _getBuyboxFromDom(targetAsin);
			const qty = isAvailable ? _getQuantityFromDom() || 1 : 0;
			return {
				price: buybox ? buybox.priceAmount : null,
				currency: buybox ? _resolveCurrency(buybox.currencySymbol) : "USD",
				quantity: qty
			};
		}
		/** Short fingerprint of the visible price, used to notice when it changes. */
		function _buyboxSignature() {
			const buybox = _getBuyboxFromDom();
			return buybox ? `${buybox.priceAmount}|${buybox.currencySymbol || ""}` : "";
		}
		async function _iframeScrapeVariant(asin, budgetMs) {
			budgetMs = budgetMs || 9e3;
			let frame;
			try {
				frame = document.createElement("iframe");
				frame.setAttribute("aria-hidden", "true");
				frame.style.cssText = "position:fixed;width:1200px;height:900px;left:-99999px;top:0;visibility:hidden;pointer-events:none;";
				frame.src = `${location.origin}/dp/${encodeURIComponent(asin)}?th=1&psc=1`;
				document.body.appendChild(frame);
				const startedAt = Date.now();
				let asinMatched = false;
				let firstPoll = true;
				while (Date.now() - startedAt < budgetMs) {
					if (!firstPoll) await _sleep(400);
					firstPoll = false;
					let doc;
					try {
						doc = frame.contentDocument;
					} catch (_) {
						continue;
					}
					if (!doc || !doc.body) continue;
					if ((doc.querySelector("input#ASIN, input#asin")?.value || "").toUpperCase() !== asin.toUpperCase()) continue;
					asinMatched = true;
					const buybox = _getBuyboxFromDom(asin, doc);
					if (buybox && buybox.priceAmount > 0) {
						const avail = _checkStock(doc);
						return {
							price: buybox.priceAmount,
							currency: _resolveCurrency(buybox.currencySymbol || "$"),
							quantity: avail ? _getQuantityFromDom(doc) || 1 : 0
						};
					}
				}
				if (asinMatched) return {
					price: null,
					currency: null,
					quantity: 0,
					unavailable: true
				};
			} catch (_) {} finally {
				try {
					if (frame) frame.remove();
				} catch (_) {}
			}
			return null;
		}
		async function _fetchScrapeVariant(asin, timeoutMs) {
			if (typeof fetch !== "function" || typeof DOMParser === "undefined") return null;
			let timer;
			try {
				const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
				if (ctrl) timer = setTimeout(() => ctrl.abort(), timeoutMs || 9e3);
				const resp = await fetch(`${location.origin}/dp/${encodeURIComponent(asin)}?th=1&psc=1`, {
					credentials: "include",
					signal: ctrl ? ctrl.signal : void 0
				});
				if (!resp || !resp.ok) return resp && (resp.status === 503 || resp.status === 429) ? { captcha: true } : null;
				const doc = new DOMParser().parseFromString(await resp.text(), "text/html");
				if (_isBotCheck(doc, resp.url)) return { captcha: true };
				if ((doc.querySelector("input#ASIN, input#asin")?.value || "").toUpperCase() !== String(asin).toUpperCase()) return null;
				const buybox = _getBuyboxFromDom(asin, doc);
				if (buybox && buybox.priceAmount > 0) {
					const avail = _checkStock(doc);
					return {
						price: buybox.priceAmount,
						currency: _resolveCurrency(buybox.currencySymbol || "$"),
						quantity: avail ? _getQuantityFromDom(doc) || 1 : 0
					};
				}
				return {
					price: null,
					currency: null,
					quantity: 0,
					unavailable: true
				};
			} catch (_) {
				return null;
			} finally {
				if (timer) clearTimeout(timer);
			}
		}
		function _harvestDomVariantPrices() {
			const map = {};
			try {
				document.querySelectorAll("li[data-asin], [data-csa-c-item-id][data-asin], [data-defaultasin]").forEach((el) => {
					const asin = (el.getAttribute("data-asin") || el.getAttribute("data-defaultasin") || "").trim().toUpperCase();
					if (!asin || map[asin]) return;
					const priceEl = el.querySelector(".a-price .a-offscreen, .a-price, .twisterSwatchPrice");
					const parsed = _cleanPriceText(priceEl ? priceEl.textContent || "" : "");
					if (parsed && parsed.price > 0) map[asin] = {
						price: parsed.price,
						symbol: parsed.symbol || "$"
					};
				});
			} catch (_) {}
			return map;
		}
		async function _waitForBuyboxSettle(prevSig, maxMs) {
			maxMs = maxMs || 1500;
			const priceRoot = document.querySelector("#corePrice_feature_div, #corePriceDisplay_desktop_feature_div, #apex_desktop, #ppd") || document.body;
			let mutated = false;
			const priceObserver = new MutationObserver(() => {
				mutated = true;
			});
			try {
				priceObserver.observe(priceRoot, {
					subtree: true,
					childList: true,
					characterData: true
				});
			} catch (_) {}
			const start = Date.now();
			let last = _buyboxSignature();
			let stable = 0;
			while (Date.now() - start < maxMs) {
				await _sleep(75);
				const sig = _buyboxSignature();
				if (sig === last && sig !== "") {
					stable++;
					if (stable >= 2 && (sig !== prevSig || mutated)) break;
					if (stable >= 5) break;
				} else {
					stable = 0;
					last = sig;
				}
			}
			priceObserver.disconnect();
		}
		/**
		* Clicks the option for each dimension so the page switches to `asin`.
		* optionsByContainer[n] lists the choices of the nth picker; dimKeyByContainer[n]
		* names its dimension when the picker came from the inline layout.
		*/
		async function _selectVariant(twister, asin, varContainers, optionsByContainer, dimKeyByContainer) {
			const dimIndices = twister.asinToDimensionIndexMap[asin];
			if (!dimIndices) return;
			for (let containerIdx = 0; containerIdx < dimIndices.length; containerIdx++) try {
				const remappedDimKey = dimKeyByContainer[containerIdx];
				const remappedDimIdx = remappedDimKey ? twister.dimensions.findIndex((dim) => dim === remappedDimKey) : -1;
				if (remappedDimIdx < 0 && optionsByContainer[containerIdx] === void 0) continue;
				const optIdx = dimIndices[remappedDimIdx >= 0 ? remappedDimIdx : containerIdx];
				const optionsForDim = optionsByContainer[containerIdx];
				if (!optionsForDim) continue;
				const optEntry = optionsForDim[optIdx];
				if (!optEntry) continue;
				const container = varContainers[containerIdx];
				if (typeof optEntry === "string") {
					if (container && container.querySelectorAll("option").length > 0) {
						let optEl = document.querySelector(optEntry);
						let guard = 0;
						while (!optEl && guard++ < 40) {
							const dropBtn = container && container.querySelector("span[data-action=\"a-dropdown-button\"]");
							if (dropBtn) dropBtn.click();
							await _sleep(50);
							optEl = document.querySelector(optEntry);
						}
						if (optEl) optEl.click();
					}
				} else {
					const el = optEntry;
					const btn = el.querySelector("button");
					if (btn) btn.click();
					else {
						const inp = el.querySelector("input");
						if (inp) inp.click();
						else el.querySelector("a")?.click();
					}
				}
				await _sleep(50);
			} catch (_) {}
		}
		/** Switches the page to `asin` and reads its price; price is null if the page never switched. */
		async function _clickAndScrapeVariant(twister, asin, varContainers, optionsByContainer, dimKeyByContainer) {
			if ((document.querySelector("input#ASIN, input#asin")?.value || "").toUpperCase() === asin.toUpperCase()) return _getBuyboxAndQtyFromDom(asin);
			const prevSig = _buyboxSignature();
			await _selectVariant(twister, asin, varContainers, optionsByContainer, dimKeyByContainer);
			let matched = false;
			let retries = 0;
			const maxRetries = 10;
			while (retries++ < maxRetries) {
				const currentAsin = document.querySelector("input#ASIN, input#asin")?.value;
				if (currentAsin && currentAsin.toUpperCase() === asin.toUpperCase()) {
					matched = true;
					break;
				}
				await _sleep(100);
			}
			if (matched) {
				await _waitForBuyboxSettle(prevSig);
				return _getBuyboxAndQtyFromDom(asin);
			}
			console.warn(`[SS ScraperV2] ASIN mismatch after click. Target: ${asin}, Found: ${document.querySelector("input#ASIN, input#asin")?.value}`);
			try {
				const el = document.querySelector(".twister-plus-buying-options-price-data");
				if (el && el.textContent) {
					const priceData = JSON.parse(el.textContent);
					const offers = priceData && priceData.desktop_buybox_group_1;
					const hit = Array.isArray(offers) ? offers.find((entry) => entry && entry.asin && entry.asin.toUpperCase() === asin.toUpperCase()) : null;
					if (hit && hit.priceAmount > 0) return {
						price: hit.priceAmount,
						currency: _resolveCurrency(hit.currencySymbol || "$"),
						quantity: _checkStock() ? _getQuantityFromDom() || 1 : 0
					};
				}
			} catch (_) {}
			return {
				price: null,
				currency: null,
				quantity: 0
			};
		}
		/**
		* Scrapes the product and every variant. Variants are listed from page data, then
		* priced in tiers: swatch, visible page, clicks, fetch, hidden iframe. A variant no
		* tier could price keeps price null and is left out of the listing.
		*/
		async function scrapeProductWithVariants(options) {
			options = options || {};
			const minQty = options.minQty || 0;
			const allowLowQty = options.allowLowQty || false;
			_captchaGuard();
			const texts = _scriptsText();
			const base = _baseFields();
			const specs = _collectSpecsDom();
			const twisterText = _findScript(texts, "twister-js-init-dpx-data") || _findScript(texts, "dimensionToAsinMap");
			const twister = twisterText ? _parseTwisterFields(twisterText) : {};
			const parentAsin = twister.parentAsin || base.currentAsin;
			let colorImagesMap = {};
			try {
				for (const scriptText of texts) if (scriptText.includes("colorImages")) {
					const parsed = _extractColorImages(scriptText.includes("jQuery.parseJSON") ? scriptText.replace(/\\'/g, "'") : scriptText);
					if (parsed && Object.keys(parsed).length > 0) for (const [color, colorSet] of Object.entries(parsed)) {
						if (color === "initial" && colorImagesMap[color]) continue;
						if (!colorImagesMap[color] || colorSet.length > colorImagesMap[color].length) colorImagesMap[color] = colorSet;
					}
				}
			} catch (_) {}
			const images = _collectImages(texts, colorImagesMap);
			const inStock = _checkStock();
			const hasTwister = twister.dimensionValuesDisplayData && Object.keys(twister.dimensionValuesDisplayData).length > 1 && Array.isArray(twister.dimensions) && twister.dimensions.length > 0;
			const buybox = _getBuyboxFromDom();
			const basePrice = buybox ? buybox.priceAmount : 0;
			const baseCurrency = buybox ? _resolveCurrency(buybox.currencySymbol || "$") : "USD";
			let variants;
			let variantScanBlocked = false;
			if (!hasTwister) variants = [{
				attrs: {},
				price: buybox ? basePrice : null,
				priceVerified: !!buybox,
				currency: baseCurrency,
				quantity: _getQuantityFromDom() || 0,
				imgProp: void 0,
				img: void 0
			}];
			else {
				variants = Object.keys(twister.dimensionValuesDisplayData).map((asin) => {
					const attrs = _attrsForAsin(twister, asin);
					const { img, images: variantImages, imgProp } = _imageForVariant(twister, attrs, colorImagesMap);
					return {
						attrs,
						price: null,
						priceVerified: false,
						currency: baseCurrency,
						quantity: 0,
						img,
						images: variantImages || [],
						imgProp,
						supplierVariantId: asin,
						_enriched: false
					};
				});
				const domPriceMap = _harvestDomVariantPrices();
				variants.forEach((variant) => {
					const hit = domPriceMap[(variant.supplierVariantId || "").toUpperCase()];
					if (hit) {
						variant.price = hit.price;
						variant.priceVerified = true;
						variant.currency = _resolveCurrency(hit.symbol);
						variant._priceFromDom = true;
					}
				});
				const curAsin = (document.querySelector("input#ASIN, input#asin")?.value || "").toUpperCase();
				variants.forEach((variant) => {
					if (!variant._enriched && (variant.supplierVariantId || "").toUpperCase() === curAsin) {
						const reading = _getBuyboxAndQtyFromDom(variant.supplierVariantId);
						if (reading.price != null) {
							variant.price = reading.price;
							variant.priceVerified = true;
							if (reading.currency) variant.currency = reading.currency;
							variant.quantity = reading.quantity;
							variant._enriched = true;
						}
					}
				});
				const varContainers = Array.from(document.querySelectorAll("div[id*=\"variation_\"]"));
				if (varContainers.length === 0) console.log("[SS ScraperV2] no classic twister containers — skipping click tier (inline twister navigates); iframe tier will price variants");
				else try {
					const originalAsin = base.currentAsin;
					const optionsByContainer = [];
					const dimKeyByContainer = {};
					varContainers.forEach((container, containerIdx) => {
						const selectOpts = Array.from(container.querySelectorAll("option")).filter((opt) => !(opt.getAttribute("data-a-id") || "").includes("-1")).map((opt) => "#" + opt.getAttribute("data-a-id"));
						const liEls = Array.from(container.querySelectorAll("li"));
						optionsByContainer[containerIdx] = [...selectOpts, ...liEls];
					});
					document.querySelectorAll("div[id*=\"inline-twister-expander-content\"]").forEach((el, containerIdx) => {
						if (!optionsByContainer[containerIdx]) {
							optionsByContainer[containerIdx] = Array.from(el.querySelectorAll("li"));
							const suffix = el.id.replace("inline-twister-expander-content-", "");
							if (suffix) dimKeyByContainer[containerIdx] = suffix;
						}
					});
					for (const variant of variants) {
						if (variant._enriched) continue;
						try {
							const reading = await _clickAndScrapeVariant(twister, variant.supplierVariantId, varContainers, optionsByContainer, dimKeyByContainer);
							if (reading.price != null) {
								variant.price = reading.price;
								variant.priceVerified = true;
								variant._enriched = true;
							}
							if (reading.currency) variant.currency = reading.currency;
							variant.quantity = reading.quantity;
						} catch (err) {
							console.warn(`[SS ScraperV2] failed to scrape variant ${variant.supplierVariantId}:`, err);
						}
					}
					if (originalAsin) try {
						await _selectVariant(twister, originalAsin, varContainers, optionsByContainer, dimKeyByContainer);
					} catch (_) {}
				} catch (e) {
					console.warn("[SS ScraperV2] click tier failed (iframe tier will retry):", e?.message || e);
				}
				const IFRAME_CONCURRENCY = 2;
				const FETCH_CONCURRENCY = 2;
				const FETCH_GAP_MS = options.variantGapMs != null ? options.variantGapMs : 300;
				const totalBudgetMs = options.variantBudgetMs || 9e4;
				const perVariantMs = options.variantTimeoutMs || 9e3;
				const scanStart = Date.now();
				try {
					const pendingFetch = typeof fetch === "function" && typeof DOMParser !== "undefined" ? variants.filter((variant) => !variant._enriched && !variant._unavailable && variant.supplierVariantId) : [];
					let cursor = 0;
					const fetchWorker = async () => {
						while (cursor < pendingFetch.length && !variantScanBlocked) {
							const variant = pendingFetch[cursor++];
							const left = totalBudgetMs - (Date.now() - scanStart);
							if (left <= 0) return;
							const reading = await _fetchScrapeVariant(variant.supplierVariantId, Math.min(perVariantMs, left));
							if (reading && reading.captcha) {
								variantScanBlocked = true;
								return;
							}
							if (FETCH_GAP_MS > 0) await _sleep(FETCH_GAP_MS);
							if (!reading) continue;
							if (reading.price != null) {
								variant.price = reading.price;
								variant.priceVerified = true;
								if (reading.currency) variant.currency = reading.currency;
								variant.quantity = reading.quantity;
								variant._enriched = true;
								variant._viaIframe = true;
							} else if (reading.unavailable) {
								variant.quantity = 0;
								variant._unavailable = true;
							}
						}
					};
					await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, pendingFetch.length) }, fetchWorker));
				} catch (e) {
					console.warn("[SS ScraperV2] fetch tier failed (iframe tier will retry):", e?.message || e);
				}
				try {
					const pending = variantScanBlocked ? [] : variants.filter((variant) => !variant._enriched && !variant._unavailable && variant.supplierVariantId);
					const tierStart = scanStart;
					let cursor = 0;
					const worker = async () => {
						while (cursor < pending.length) {
							const variant = pending[cursor++];
							const left = totalBudgetMs - (Date.now() - tierStart);
							if (left <= 0) return;
							const reading = await _iframeScrapeVariant(variant.supplierVariantId, Math.min(perVariantMs, left));
							if (reading && reading.price != null) {
								variant.price = reading.price;
								variant.priceVerified = true;
								if (reading.currency) variant.currency = reading.currency;
								variant.quantity = reading.quantity;
								variant._enriched = true;
								variant._viaIframe = true;
							} else if (reading && reading.unavailable) {
								variant.quantity = 0;
								variant._unavailable = true;
							}
						}
					};
					await Promise.all(Array.from({ length: Math.min(IFRAME_CONCURRENCY, pending.length) }, worker));
				} catch (e) {
					console.warn("[SS ScraperV2] iframe tier failed (remaining variants stay unverified):", e?.message || e);
				}
				let nClick = 0, nIframe = 0, nSwatch = 0, nUnverified = 0;
				variants.forEach((variant) => {
					if (variant._viaIframe) nIframe++;
					else if (variant._enriched) nClick++;
					else if (variant._priceFromDom) nSwatch++;
					else nUnverified++;
					if (!variant._enriched && variant._priceFromDom && !variant._unavailable) variant.quantity = 1;
					if (!variant.priceVerified) {
						variant.price = null;
						variant.quantity = 0;
					}
					delete variant._enriched;
					delete variant._priceFromDom;
					delete variant._viaIframe;
					delete variant._unavailable;
				});
				console.log(`[SS ScraperV2] variant pricing: ${variants.length} total — ${nClick} click/live-verified, ${nIframe} iframe-verified, ${nSwatch} swatch-priced, ${nUnverified} UNVERIFIED (excluded from listing)`);
				if (!variants.some((variant) => variant.priceVerified)) {
					if (variantScanBlocked) throw new Error(BOT_CHECK_MESSAGE);
					throw new Error("Could not read a price for any variation — reload the Amazon page and scan again");
				}
				const qualified = variants.filter((variant) => !variant.priceVerified || (variant.quantity || 0) >= minQty);
				if (!qualified.some((variant) => variant.priceVerified)) if (variants.length > 0) {
					if (!allowLowQty) throw new Error("This product is low on quantity");
				} else throw new Error("Zero variations found");
				else variants = qualified;
			}
			const verified = variants.filter((variant) => variant.priceVerified);
			const curId = String(base.currentAsin || "").toUpperCase();
			const selected = verified.find((variant) => String(variant.supplierVariantId || "").toUpperCase() === curId) || verified.find((variant) => variant.quantity > 0) || verified[0] || variants[0];
			if (base.brand && !specs.Brand) specs.Brand = base.brand;
			return {
				asin: base.currentAsin,
				parentAsin,
				title: base.title,
				brand: base.brand,
				price: selected && selected.price != null ? selected.price : 0,
				currency: selected ? selected.currency.length === 3 ? selected.currency : _resolveCurrency(selected.currency) : baseCurrency,
				quantity: selected ? selected.quantity : 0,
				shippingCost: base.shippingCost,
				unverifiedVariantCount: variants.length - verified.length,
				variantScanBlocked,
				marketplace: "amazon",
				url: window.location.href,
				images,
				bulletPoints: base.bulletPoints,
				description: base.description,
				category: base.category,
				condition: base.condition,
				shippingInfo: base.shippingInfo,
				rating: base.rating,
				reviewCount: base.reviewCount,
				specs,
				inStock,
				variants,
				hasVariants: variants.length > 1,
				scrapedAt: Date.now()
			};
		}
		/** Scrapes only the variant shown on the page, without clicking or fetching. */
		async function scrapeSingleProduct() {
			_captchaGuard();
			const texts = _scriptsText();
			const base = _baseFields();
			const specs = _collectSpecsDom();
			const twisterText = _findScript(texts, "twister-js-init-dpx-data") || _findScript(texts, "dimensionToAsinMap");
			const twister = twisterText ? _parseTwisterFields(twisterText) : {};
			const parentAsin = twister.parentAsin || base.currentAsin;
			let images = [];
			try {
				const atf = _findScript(texts, "ImageBlockATF");
				if (atf) {
					const colorImages = _extractColorImages(atf);
					const initial = colorImages.initial || colorImages[Object.keys(colorImages)[0]] || [];
					const seen = /* @__PURE__ */ new Set();
					initial.forEach((img) => {
						const fullSizeUrl = _stripSizeModifier(img.hiRes || img.large || img.thumb);
						if (fullSizeUrl && !seen.has(fullSizeUrl)) {
							seen.add(fullSizeUrl);
							images.push(fullSizeUrl);
						}
					});
				}
			} catch (_) {}
			if (images.length === 0) images = _collectImages([], {});
			let attrs = {};
			try {
				if (twister.asinToDimensionIndexMap && base.currentAsin && twister.asinToDimensionIndexMap[base.currentAsin]) attrs = _attrsForAsin(twister, base.currentAsin);
			} catch (_) {}
			if (Object.keys(attrs).length === 0) try {
				const selColor = document.querySelector("#variation_color_name .selection, #variation_color_name .a-color-base")?.textContent?.trim();
				const selSize = document.querySelector("#variation_size_name .selection, #variation_size_name .a-color-base")?.textContent?.trim();
				if (selColor) attrs["Color"] = { productName: selColor };
				if (selSize) attrs["Size"] = { productName: selSize };
			} catch (_) {}
			const buybox = _getBuyboxFromDom();
			const price = buybox ? buybox.priceAmount : 0;
			const currency = buybox ? _resolveCurrency(buybox.currencySymbol || "$") : "USD";
			const quantity = _getQuantityFromDom() || 0;
			if (base.brand && !specs.Brand) specs.Brand = base.brand;
			const selectedVariant = {
				attrs,
				price: buybox ? price : null,
				priceVerified: !!buybox,
				currency,
				quantity,
				img: images[0] || null,
				imgProp: void 0,
				supplierVariantId: base.currentAsin
			};
			return {
				asin: base.currentAsin,
				parentAsin,
				title: base.title,
				brand: base.brand,
				price,
				currency,
				quantity,
				shippingCost: base.shippingCost,
				unverifiedVariantCount: buybox ? 0 : 1,
				marketplace: "amazon",
				url: window.location.href,
				images,
				bulletPoints: base.bulletPoints,
				description: base.description,
				category: base.category,
				condition: base.condition,
				shippingInfo: base.shippingInfo,
				rating: base.rating,
				reviewCount: base.reviewCount,
				specs,
				inStock: _checkStock(),
				variants: [selectedVariant],
				hasVariants: false,
				isSingleMode: true,
				scrapedAt: Date.now()
			};
		}
		window.SsAmazonScraperV2 = {
			scrapeProductWithVariants,
			scrapeSingleProduct
		};
		window.SsAmazonScraperV2._internals = {
			_extractBalanced,
			_extractKeyedValue,
			_parseFragment,
			_stripSizeModifier,
			_extractColorImages,
			_cleanSpecPair,
			_parseTwisterFields,
			_cleanPriceText,
			_normalizeBrandText,
			_getBuyboxFromDom,
			_clickAndScrapeVariant,
			_harvestDomVariantPrices,
			_iframeScrapeVariant,
			_isNonPayablePrice,
			_currencyForHost,
			_resolveCurrency,
			_parseShippingCost,
			_imageForVariant,
			_baseFields,
			_detectCondition,
			_isBotCheck
		};
	})();
	//#endregion
	//#region suppliers/core/supplier-adapter.js
	window.SSSupplierAdapter = (() => {
		"use strict";
		const REQUIRED_FIELDS = [
			"sourceId",
			"supplier",
			"title"
		];
		/**
		* Validate a normalized product has the minimum fields the universal pipeline
		* (productToDraft → adaptProduct) needs. Does NOT validate marketplace rules —
		* that is the MarketplaceAdapter's job.
		* @param {object} product normalized product
		* @returns {{ valid: boolean, errors: string[] }}
		*/
		function validate(product) {
			const errors = [];
			if (!product || typeof product !== "object") return {
				valid: false,
				errors: ["product is not an object"]
			};
			for (const key of REQUIRED_FIELDS) {
				const v = product[key];
				if (v === void 0 || v === null || v === "") errors.push(`missing ${key}`);
			}
			if (!Array.isArray(product.images)) errors.push("images must be an array");
			if (!Array.isArray(product.variants)) errors.push("variants must be an array");
			return {
				valid: errors.length === 0,
				errors
			};
		}
		/**
		* Assert an object looks like a supplier adapter. Throws on contract violation —
		* called by the registry at register() time so a broken adapter fails loud.
		* @param {object} adapter
		*/
		function assertContract(adapter) {
			if (!adapter || typeof adapter !== "object") throw new Error("adapter must be an object");
			if (!adapter.supplierId || typeof adapter.supplierId !== "string") throw new Error("adapter.supplierId must be a non-empty string");
			for (const fn of ["matchUrl", "normalize"]) if (typeof adapter[fn] !== "function") throw new Error(`adapter.${fn} must be a function`);
			return true;
		}
		return {
			REQUIRED_FIELDS,
			validate,
			assertContract
		};
	})();
	//#endregion
	//#region suppliers/core/registry.js
	window.SSSupplierRegistry = (() => {
		"use strict";
		const _adapters = [];
		/**
		* Register a supplier adapter. Validates the contract — a broken adapter throws
		* here, at registration, not at scrape time.
		* @param {object} adapter
		*/
		function register(adapter) {
			if (window.SSSupplierAdapter) window.SSSupplierAdapter.assertContract(adapter);
			const i = _adapters.findIndex((a) => a.supplierId === adapter.supplierId);
			if (i >= 0) _adapters[i] = adapter;
			else _adapters.push(adapter);
			return adapter;
		}
		/**
		* Find the adapter that matches a URL. First match wins (registration order).
		* @param {string} url
		* @returns {object|null}
		*/
		function match(url) {
			if (!url) return null;
			for (const a of _adapters) try {
				if (a.matchUrl(url)) return a;
			} catch (_) {}
			return null;
		}
		/**
		* Get a registered adapter by supplierId.
		* @param {string} supplierId
		* @returns {object|null}
		*/
		function get(supplierId) {
			return _adapters.find((a) => a.supplierId === supplierId) || null;
		}
		/** List registered supplierIds (debug / introspection). */
		function list() {
			return _adapters.map((a) => a.supplierId);
		}
		/**
		* Display metadata for a supplier — name + identifier label for UI chrome
		* (panel top bar, side panel). Never throws: unknown/missing suppliers get a
		* capitalized name and a generic "ID" label so the UI renders for suppliers
		* that have no adapter loaded in this context.
		* @param {string} supplierId normalized product.supplier (e.g. 'amazon')
		* @returns {{ displayName: string, idLabel: string }}
		*/
		function getMeta(supplierId) {
			const a = get(supplierId);
			const fallbackName = supplierId ? String(supplierId).charAt(0).toUpperCase() + String(supplierId).slice(1) : "Supplier";
			return {
				displayName: a && a.displayName || fallbackName,
				idLabel: a && a.idLabel || "ID"
			};
		}
		/** Clear all adapters — test isolation only. */
		function _reset() {
			_adapters.length = 0;
		}
		return {
			register,
			match,
			get,
			getMeta,
			list,
			_reset
		};
	})();
	//#endregion
	//#region suppliers/amazon/adapter.js
	window.SSAmazonAdapter = (() => {
		"use strict";
		const HOST_RE = /(^|\.)amazon\.(com|co\.uk|de|ca|com\.au)$/i;
		function matchUrl(url) {
			try {
				return HOST_RE.test(new URL(url).hostname);
			} catch (_) {
				return false;
			}
		}
		function _usableResult(r, needVariants) {
			if (!r || !r.title) return false;
			if (needVariants && (!Array.isArray(r.variants) || r.variants.length === 0)) return false;
			return true;
		}
		async function scrapeProduct(opts) {
			const v2 = window.SsAmazonScraperV2;
			if (v2) try {
				const r = await v2.scrapeSingleProduct(opts);
				if (_usableResult(r, false)) return r;
				console.warn("[SSAmazonAdapter] v2 single result unusable — falling back to v1");
			} catch (e) {
				if (/CAPTCHA/i.test(e?.message || "")) throw e;
				console.warn("[SSAmazonAdapter] v2 scrapeSingleProduct failed, using v1:", e?.message || e);
			}
			const s = window.SsAmazonVariantScraper;
			if (!s) throw new Error("SsAmazonVariantScraper not loaded");
			return s.scrapeSingleProduct(opts);
		}
		async function scrapeVariants(opts) {
			const v2 = window.SsAmazonScraperV2;
			if (v2) try {
				const r = await v2.scrapeProductWithVariants(opts);
				if (_usableResult(r, true)) return r;
				console.warn("[SSAmazonAdapter] v2 variants result unusable — falling back to v1");
			} catch (e) {
				if (/CAPTCHA|low on quantity/i.test(e?.message || "")) throw e;
				console.warn("[SSAmazonAdapter] v2 scrapeProductWithVariants failed, using v1:", e?.message || e);
			}
			const s = window.SsAmazonVariantScraper;
			if (!s) throw new Error("SsAmazonVariantScraper not loaded");
			return s.scrapeProductWithVariants(opts);
		}
		/**
		* Raw scraper output → universal NormalizedProduct. Pure. The only transform:
		* derive sourceId (parentAsin → asin) and set supplier. Everything else passes
		* through unchanged so no scrape behavior is altered.
		* @param {object} raw scraper output ({ asin, parentAsin, marketplace:'amazon', ... })
		* @returns {object} normalized product
		*/
		function normalize(raw) {
			raw = raw || {};
			const sourceId = raw.sourceId || raw.parentAsin || raw.asin || "";
			const product = {
				...raw,
				sourceId,
				supplier: raw.marketplace || raw.supplier || "amazon",
				images: Array.isArray(raw.images) ? raw.images : [],
				variants: Array.isArray(raw.variants) ? raw.variants : [],
				asin: raw.asin || null,
				parentAsin: raw.parentAsin || raw.asin || null
			};
			return window.SSVariationNormalizer ? window.SSVariationNormalizer.normalizeProduct(product, {
				dedupe: true,
				dropInvalid: true
			}) : product;
		}
		return {
			supplierId: "amazon",
			displayName: "Amazon",
			idLabel: "ASIN",
			matchUrl,
			scrapeProduct,
			scrapeVariants,
			normalize,
			validate: (p) => window.SSSupplierAdapter ? window.SSSupplierAdapter.validate(p) : {
				valid: true,
				errors: []
			}
		};
	})();
	if (typeof window.SSSupplierRegistry !== "undefined") window.SSSupplierRegistry.register(window.SSAmazonAdapter);
	//#endregion
	//#region content_scripts/amazon_injector.js
	var uiInjected = false;
	function _ssSanitizeHtml(html) {
		if (html == null) return "";
		if (typeof SSSanitizer !== "undefined") return SSSanitizer.sanitizeHtml(html);
		try {
			const doc = new DOMParser().parseFromString(String(html), "text/html");
			doc.body.querySelectorAll("script,iframe,object,embed,link,meta,style,base,form").forEach((el) => el.remove());
			doc.body.querySelectorAll("*").forEach((el) => {
				for (const attr of Array.from(el.attributes)) {
					const n = attr.name.toLowerCase();
					const v = String(attr.value).replace(/\s+/g, "").toLowerCase();
					if (n.startsWith("on")) el.removeAttribute(attr.name);
					else if ([
						"href",
						"src",
						"action",
						"formaction"
					].includes(n) && (v.startsWith("javascript:") || v.startsWith("data:") || v.startsWith("vbscript:"))) el.removeAttribute(attr.name);
				}
			});
			return doc.body.innerHTML;
		} catch {
			return String(html).replace(/[<>&"']/g, (c) => ({
				"<": "&lt;",
				">": "&gt;",
				"&": "&amp;",
				"\"": "&quot;",
				"'": "&#39;"
			})[c]);
		}
	}
	function _ssEscapeText(value) {
		return String(value == null ? "" : value).replace(/[<>&"']/g, (c) => ({
			"<": "&lt;",
			">": "&gt;",
			"&": "&amp;",
			"\"": "&quot;",
			"'": "&#39;"
		})[c]);
	}
	var cache = {
		data: /* @__PURE__ */ new Map(),
		timestamps: /* @__PURE__ */ new Map(),
		get(key, ttl = 6e4) {
			if (!this.data.has(key)) return null;
			const timestamp = this.timestamps.get(key) || 0;
			if (Date.now() - timestamp > ttl) {
				this.data.delete(key);
				this.timestamps.delete(key);
				return null;
			}
			return this.data.get(key);
		},
		set(key, value) {
			this.data.set(key, value);
			this.timestamps.set(key, Date.now());
		},
		clear() {
			this.data.clear();
			this.timestamps.clear();
		}
	};
	var waitForElement = (selector, timeout = 5e3) => {
		return new Promise((resolve, reject) => {
			const cached = cache.get(`element_${selector}`);
			if (cached && document.contains(cached)) return resolve(cached);
			const existing = document.querySelector(selector);
			if (existing) {
				cache.set(`element_${selector}`, existing);
				return resolve(existing);
			}
			const observer = new MutationObserver(() => {
				const element = document.querySelector(selector);
				if (element) {
					observer.disconnect();
					cache.set(`element_${selector}`, element);
					resolve(element);
				}
			});
			observer.observe(document.body, {
				childList: true,
				subtree: true
			});
			setTimeout(() => {
				observer.disconnect();
				reject(/* @__PURE__ */ new Error(`Element ${selector} not found within ${timeout}ms`));
			}, timeout);
		});
	};
	var scrapeCompleteProductData = () => {
		console.log("[Scraper] Starting comprehensive product data extraction...");
		const getElText = (selector) => {
			const el = document.querySelector(selector);
			return el ? el.innerText.trim() : "";
		};
		const getElAttr = (selector, attr) => {
			const el = document.querySelector(selector);
			return el ? el.getAttribute(attr) : "";
		};
		const getAllElText = (selector) => {
			return Array.from(document.querySelectorAll(selector)).map((el) => el.innerText.trim()).filter((text) => text);
		};
		const productData = {
			asin: document.querySelector("input#asin")?.value || window.location.pathname.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || "",
			title: getElText("#productTitle"),
			brand: getElText("#bylineInfo")?.replace(/^(Brand:|Visit the|Store)/, "").trim(),
			price: getElText(".a-price .a-offscreen") || getElText("#corePrice_feature_div .a-price"),
			listPrice: getElText(".a-text-price .a-offscreen"),
			savings: getElText(".savingsPercentage"),
			mainImage: getElAttr("#landingImage", "src") || getElAttr("#imgBlkFront", "src"),
			allImages: Array.from(document.querySelectorAll("#altImages li img, #imageBlock img")).map((img) => {
				let src = img.getAttribute("data-old-hires") || img.getAttribute("data-a-dynamic-image") || img.src;
				if (src && src.includes("._")) src = src.replace(/\._[A-Z0-9,]+_\./, ".");
				return src;
			}).filter((src) => src && !src.includes("base64") && !src.includes("transparent-pixel")).filter((src, index, self) => self.indexOf(src) === index),
			bulletPoints: getAllElText("#feature-bullets li span.a-list-item"),
			description: getElText("#productDescription") || getElText("#feature-bullets + div"),
			category: getAllElText("#wayfinding-breadcrumbs_container li span a, .a-breadcrumb a"),
			rating: getElText("#acrPopover")?.match(/[\d.]+/)?.[0] || getElText(".a-icon-star")?.match(/[\d.]+/)?.[0] || "",
			reviewCount: getElText("#acrCustomerReviewText")?.match(/[\d,]+/)?.[0] || "",
			availability: getElText("#availability span") || getElText("#availability"),
			shipping: getElText("#mir-layout-DELIVERY_BLOCK"),
			specifications: {},
			aplusContent: null,
			scrapedAt: (/* @__PURE__ */ new Date()).toISOString(),
			url: window.location.href
		};
		const techSpecTable = document.querySelector("#productDetails_techSpec_section_1");
		if (techSpecTable) techSpecTable.querySelectorAll("tr").forEach((row) => {
			const key = row.querySelector("th")?.innerText.trim();
			const value = row.querySelector("td")?.innerText.trim();
			if (key && value) productData.specifications[key] = value;
		});
		const detailBullets = document.querySelector("#detailBullets_feature_div");
		if (detailBullets) detailBullets.querySelectorAll("li span.a-list-item").forEach((item) => {
			const text = item.innerText;
			const colonIndex = text.indexOf(":");
			if (colonIndex > 0) {
				const key = text.substring(0, colonIndex).replace(/[\n\t]/g, "").trim();
				const value = text.substring(colonIndex + 1).trim();
				if (key && value) productData.specifications[key] = value;
			}
		});
		const prodDetails = document.querySelector("#prodDetails");
		if (prodDetails) prodDetails.querySelectorAll("tr").forEach((row) => {
			const cells = row.querySelectorAll("th, td");
			if (cells.length >= 2) {
				const key = cells[0].innerText.trim();
				const value = cells[1].innerText.trim();
				if (key && value && !productData.specifications[key]) productData.specifications[key] = value;
			}
		});
		const aplusDiv = document.querySelector("#aplus_feature_div") || document.querySelector("#aplus") || document.querySelector("#aplusBrandStory_feature_div");
		if (aplusDiv) productData.aplusContent = {
			text: aplusDiv.innerText.trim().substring(0, 5e3),
			images: Array.from(aplusDiv.querySelectorAll("img")).map((img) => img.src).filter((src) => src && !src.includes("transparent-pixel")),
			hasContent: true
		};
		const variantSelectors = document.querySelectorAll("#variation_size_name li, #variation_color_name li");
		if (variantSelectors.length > 0) productData.variants = Array.from(variantSelectors).map((li) => ({
			name: li.getAttribute("title") || li.innerText.trim(),
			selected: li.classList.contains("selected") || li.classList.contains("swatchSelect")
		}));
		const missingFields = ["asin", "title"].filter((field) => !productData[field]);
		if (missingFields.length > 0) console.warn("[Scraper] Missing required fields:", missingFields);
		console.log("[Scraper] Extraction complete. Fields captured:", Object.keys(productData).length);
		if (typeof ExtensionConfig !== "undefined" && ExtensionConfig.FEATURES.DEBUG_MODE) console.log("[Scraper] Product data (hidden in prod)", productData);
		return productData;
	};
	var selectTitleRow = (row) => {
		if (!row) return;
		document.querySelectorAll("#snipe-title-list .title-row").forEach((r) => r.classList.remove("selected"));
		row.classList.add("selected");
		const titleInput = row.querySelector(".title-input");
		if (titleInput && titleInput.value) {
			row.dataset.title = titleInput.value;
			console.log("✅ Selected title:", titleInput.value);
		}
	};
	var injectUI = async ({ fromSidebar = false, sidebarImages = [] } = {}) => {
		if (uiInjected) return;
		await chrome.storage.local.get("saasToken");
		if (document.getElementById("snipe-root-wrapper")) return;
		try {
			const panelUrl = chrome.runtime.getURL("ui/panel.html") + "?t=" + Date.now();
			console.log(`🔍 Injecting panel from: ${panelUrl}`);
			const uiHtml = await (await fetch(panelUrl)).text();
			const panelContent = new DOMParser().parseFromString(uiHtml, "text/html").getElementById("snipe-root-wrapper");
			if (!panelContent) {
				console.error("❌ Could not find snipe-root-wrapper in panel.html");
				return;
			}
			const popupCheck = panelContent.querySelector("#title-selection-popup");
			console.log("🔍 Pre-injection check for #title-selection-popup:", popupCheck ? "FOUND ✅" : "MISSING ❌");
			const clonedPanel = panelContent.cloneNode(true);
			clonedPanel.querySelectorAll("img").forEach((img) => {
				const srcAttr = img.getAttribute("src");
				if (srcAttr && srcAttr.startsWith("../")) {
					const cleanPath = srcAttr.replace(/^\.\.\//, "");
					img.src = chrome.runtime.getURL(cleanPath);
				}
			});
			if (!document.getElementById("sellersuit-panel-css")) try {
				const cssUrl = chrome.runtime.getURL("ui/panel.css");
				const cssText = await (await fetch(cssUrl)).text();
				const style = document.createElement("style");
				style.id = "sellersuit-panel-css";
				style.textContent = cssText;
				document.head.appendChild(style);
			} catch (err) {
				console.error("[SellerSuit] Failed to inject inline CSS:", err);
				const cssLink = document.createElement("link");
				cssLink.id = "sellersuit-panel-css";
				cssLink.rel = "stylesheet";
				cssLink.href = chrome.runtime.getURL("ui/panel.css");
				document.head.appendChild(cssLink);
			}
			document.body.prepend(clonedPanel);
			uiInjected = true;
			console.log("✅ Panel injected successfully");
			addEventListenersToPanel();
			addCalculatorEventListeners();
			if (fromSidebar) renderGalleryFromUrls(sidebarImages);
			else {
				scrapeAndDisplayInitialTitle();
				scrapeAndDisplayImages();
				scrapeAndStoreProductData();
				waitForElement("#snipe-title-btn", 2e3).then((btn) => {
					console.log("✅ Auto-clicking title button...");
					btn.click();
				}).catch((err) => console.warn("⚠️ Auto-click skipped:", err.message));
				setTimeout(() => {
					console.log("🔄 Auto-calculating price on panel load...");
					if (typeof quickCalculate === "function") quickCalculate();
				}, 1e3);
			}
			let lastUrl = window.location.href;
			setInterval(() => {
				if (window.location.href !== lastUrl) {
					lastUrl = window.location.href;
					console.log("🔄 URL changed, auto-resetting price calculation...");
					const sellItForInput = document.getElementById("sell-it-for-input");
					if (sellItForInput) sellItForInput.value = "";
					if (typeof quickCalculate === "function") quickCalculate();
				}
			}, 1e3);
		} catch (e) {
			console.error("❌ Failed to inject UI:", e);
		}
	};
	var scrapeAndStoreProductData = async () => {
		console.log("📦 [ProductScraper] Starting comprehensive product data scrape...");
		try {
			if ((await chrome.storage.local.get("panelSource")).panelSource === "sidebar") {
				console.log("[ProductScraper] sidebar mode — skip currentProduct overwrite");
				return;
			}
			const productData = scrapeFullProductData();
			await chrome.storage.local.set({
				currentProduct: productData,
				productDataTimestamp: Date.now()
			});
			if (typeof ExtensionConfig !== "undefined" && ExtensionConfig.FEATURES.DEBUG_MODE) console.log("✅ [ProductScraper] Product data saved to storage:", {
				title: productData.title?.substring(0, 50) + "...",
				bulletPoints: productData.bulletPoints?.length || 0,
				hasDescription: !!productData.description,
				brand: productData.brand
			});
		} catch (error) {
			console.error("❌ [ProductScraper] Failed to scrape/store product data:", error);
		}
	};
	var scrapeFullProductData = () => {
		const data = {
			title: "",
			description: "",
			bulletPoints: [],
			category: "",
			price: "",
			brand: "",
			features: [],
			specifications: {},
			condition: "New",
			asin: "",
			url: window.location.href
		};
		const titleEl = document.querySelector("#productTitle");
		if (titleEl) {
			data.title = titleEl.innerText.trim();
			console.log("📝 Title scraped:", data.title.substring(0, 50) + "...");
		}
		for (const selector of [
			"#feature-bullets ul li span.a-list-item",
			"#feature-bullets li span",
			".a-unordered-list.a-vertical li span.a-list-item",
			"#productFactsDesktop_feature_div li",
			"#featurebullets_feature_div li span"
		]) {
			const bullets = document.querySelectorAll(selector);
			if (bullets.length > 0) {
				bullets.forEach((bullet) => {
					const text = bullet.innerText?.trim();
					if (text && text.length > 10 && !data.bulletPoints.includes(text)) data.bulletPoints.push(text);
				});
				if (data.bulletPoints.length > 0) {
					console.log("📝 Bullet points scraped:", data.bulletPoints.length);
					break;
				}
			}
		}
		for (const selector of [
			"#productDescription p",
			"#productDescription",
			"#aplus_feature_div",
			".aplus-v2",
			"#dpx-aplus-product-description_feature_div"
		]) {
			const descEl = document.querySelector(selector);
			if (descEl) {
				const text = descEl.innerText?.trim();
				if (text && text.length > 50) {
					data.description = text.substring(0, 2e3);
					console.log("📝 Description scraped:", data.description.length, "chars");
					break;
				}
			}
		}
		for (const selector of [
			"#bylineInfo",
			"a#bylineInfo",
			".po-brand .a-span9",
			"tr.po-brand td.a-span9",
			"[data-csa-c-type=\"brand\"]"
		]) {
			const brandEl = document.querySelector(selector);
			if (brandEl) {
				let brandText = brandEl.innerText?.trim();
				brandText = brandText.replace(/^(Visit the|Brand:)\s*/i, "").replace(/\s*Store$/i, "");
				if (brandText && brandText.length > 1) {
					data.brand = brandText;
					console.log("📝 Brand scraped:", data.brand);
					break;
				}
			}
		}
		for (const selector of [
			".a-price .a-offscreen",
			".apexPriceToPay .a-offscreen",
			"#priceblock_ourprice",
			"#priceblock_dealprice",
			".a-price-whole"
		]) {
			const priceEl = document.querySelector(selector);
			if (priceEl) {
				const priceText = priceEl.innerText?.trim() || priceEl.textContent?.trim();
				if (priceText) {
					data.price = priceText;
					console.log("📝 Price scraped:", data.price);
					break;
				}
			}
		}
		const breadcrumbEl = document.querySelector("#wayfinding-breadcrumbs_feature_div ul, .a-breadcrumb");
		if (breadcrumbEl) {
			const crumbs = breadcrumbEl.querySelectorAll("li a, li span.a-list-item");
			const categories = [];
			crumbs.forEach((crumb) => {
				const text = crumb.innerText?.trim();
				if (text && text !== "›" && text.length > 1) categories.push(text);
			});
			if (categories.length > 0) {
				data.category = categories.join(" > ");
				console.log("📝 Category scraped:", data.category);
			}
		}
		document.querySelectorAll("#productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr, #detailBullets_feature_div li, .prodDetTable tr").forEach((row) => {
			const labelEl = row.querySelector("th, .a-text-bold, .prodDetSectionEntry");
			const valueEl = row.querySelector("td, span:not(.a-text-bold)");
			if (labelEl && valueEl) {
				const label = labelEl.innerText?.trim().replace(/[:\s]+$/, "");
				const value = valueEl.innerText?.trim();
				if (label && value && label.length < 50 && value.length < 200) data.specifications[label] = value;
			}
		});
		if (Object.keys(data.specifications).length > 0) console.log("📝 Specifications scraped:", Object.keys(data.specifications).length, "items");
		const asinMatch = window.location.href.match(/\/dp\/([A-Z0-9]{10})/i) || window.location.href.match(/\/product\/([A-Z0-9]{10})/i);
		if (asinMatch) {
			data.asin = asinMatch[1];
			console.log("📝 ASIN scraped:", data.asin);
		}
		data.features = [...data.bulletPoints];
		return data;
	};
	var scrapeProductDetails = () => {
		const details = {
			brand: "",
			model: "",
			color: "",
			dimensions: "",
			height: "",
			weight: "",
			description: ""
		};
		const detailBullets = document.querySelector("#detailBullets_feature_div ul, #detail-bullets_feature_div ul");
		if (detailBullets) detailBullets.querySelectorAll("li").forEach((item) => {
			const labelElement = item.querySelector(".a-text-bold");
			const valueElement = item.querySelector("span:not(.a-text-bold)");
			if (labelElement && valueElement) {
				const label = labelElement.innerText?.trim()?.toLowerCase() || "";
				const value = valueElement.innerText?.trim() || "";
				if (label.includes("product dimensions")) details.dimensions = value;
				else if (label.includes("item model number")) details.model = value;
				else if (label.includes("manufacturer")) details.brand = value;
				else if (label.includes("color")) details.color = value;
				else if (label.includes("weight")) details.weight = value;
				else if (label.includes("height")) details.height = value;
			}
		});
		document.querySelectorAll("table[id*=\"productDetails\"], #productDetails_techSpec_section_1, #productDetails_techSpec_section_2").forEach((table) => {
			(table?.querySelectorAll("tr") || []).forEach((row) => {
				const labelElement = row.querySelector("th, .a-text-bold");
				const valueElement = row.querySelector("td, span:not(.a-text-bold)");
				if (labelElement && valueElement) {
					const label = labelElement.innerText?.trim()?.toLowerCase() || "";
					const value = valueElement.innerText?.trim() || "";
					if (label.includes("brand") || label.includes("manufacturer")) {
						if (!details.brand) details.brand = value;
					} else if (label.includes("model")) {
						if (!details.model) details.model = value;
					} else if (label.includes("color")) {
						if (!details.color) details.color = value;
					} else if (label.includes("dimension")) {
						if (!details.dimensions) details.dimensions = value;
					} else if (label.includes("weight")) {
						if (!details.weight) details.weight = value;
					} else if (label.includes("height")) {
						if (!details.height) details.height = value;
					}
				}
			});
		});
		const productTitle = document.querySelector("#productTitle");
		if (productTitle) {
			const titleText = productTitle.innerText.trim();
			if (!details.brand) {
				const brandMatch = titleText.match(/^([A-Za-z\s]+?)(?:\s|$)/);
				if (brandMatch) details.brand = brandMatch[1].trim();
			}
		}
		document.querySelectorAll("[data-feature-name*=\"dimension\"], [data-feature-name*=\"weight\"], [data-feature-name*=\"color\"]").forEach((section) => {
			const label = section.getAttribute("data-feature-name")?.toLowerCase() || "";
			const value = section.innerText.trim();
			if (label.includes("dimension")) details.dimensions = value;
			else if (label.includes("weight")) details.weight = value;
			else if (label.includes("color")) details.color = value;
		});
		const descriptionElement = document.querySelector("#productDescription");
		if (descriptionElement) details.description = descriptionElement.innerText.trim();
		if (!details.weight || !details.dimensions || !details.brand) {
			const text = document.body.innerText || "";
			if (!details.weight) {
				const weightMatch = text.match(/(?:Item\s+)?Weight\s*:?\s*([0-9.]+\s*(?:ounces|oz|pounds|lbs|g|kg))/i);
				if (weightMatch) details.weight = weightMatch[1];
			}
			if (!details.dimensions) {
				const dimMatch = text.match(/(?:Product\s+)?Dimensions\s*:?\s*([0-9.]+\s*x\s*[0-9.]+\s*x\s*[0-9.]+\s*(?:inches|in|cm|mm))/i);
				if (dimMatch) details.dimensions = dimMatch[1];
			}
			if (!details.brand) {
				const brandMatch = text.match(/Brand\s*:?\s*([A-Za-z0-9\s&.\-]+)/i);
				if (brandMatch) {
					const brandStr = brandMatch[1].trim();
					if (brandStr.length > 0 && brandStr.length < 50) details.brand = brandStr;
				}
			}
		}
		return details;
	};
	var AmazonImageExtractor = class {
		constructor() {
			this.images = /* @__PURE__ */ new Set();
			this.altMap = /* @__PURE__ */ new Map();
			this.highQualityImages = [];
			this.attempts = 0;
			this.maxAttempts = 3;
		}
		sanitizeAltText(text) {
			if (!text) return "Product Image";
			return text.replace(/\b(amazon|prime|alexa|kindle|fire tv|echo|basics)\b/gi, "").replace(/\s+/g, " ").trim() || "Product Image";
		}
		async extractAllImages() {
			this.images.clear();
			this.altMap.clear();
			this.highQualityImages = [];
			await this.waitForPageLoad();
			console.log("📋 Using passive extraction methods...");
			const approaches = [
				{
					name: "Standard DOM",
					method: () => this.extractFromDOM()
				},
				{
					name: "JSON Data",
					method: () => this.extractFromJSONData()
				},
				{
					name: "Comprehensive",
					method: () => this.extractComprehensive()
				},
				{
					name: "Fallback",
					method: () => this.extractFallback()
				}
			];
			for (let i = 0; i < approaches.length; i++) {
				const approach = approaches[i];
				try {
					updateScrapeStatus(`Scraping product images (${approach.name})...`);
					await approach.method();
					if (this.images.size > 0) break;
				} catch (error) {
					console.warn(`❌ ${approach.name} failed: `, error);
				}
			}
			this.transformToHighRes();
			await this.validateImageQuality();
			return this.highQualityImages;
		}
		async extractFromFullViewModal() {
			console.log("🖱️ Starting interactive full-view modal extraction...");
			try {
				await this.waitForImageGalleryReady();
				const mainImage = document.querySelector("#landingImage, #imgTagWrapperId img, #imgBlkFront");
				if (!mainImage) throw new Error("Main product image not found");
				console.log("  Clicking main image to open modal...");
				mainImage.click();
				await this.wait(500);
				if (!document.querySelector(".a-modal-scroller, #ivLargeImage")) throw new Error("Modal did not open");
				console.log("  ✓ Modal opened successfully");
				const thumbnails = Array.from(document.querySelectorAll(".ivThumb"));
				if (thumbnails.length === 0) throw new Error("No thumbnails found in modal");
				console.log(`  Found ${thumbnails.length} thumbnails to process`);
				for (let i = 0; i < thumbnails.length; i++) try {
					const thumb = thumbnails[i];
					if (thumb.querySelector("video") || thumb.classList.contains("video") || thumb.getAttribute("aria-label")?.toLowerCase().includes("video")) {
						console.log(`  ⏭️ Skipping thumbnail ${i + 1} (video)`);
						continue;
					}
					updateScrapeStatus(`Extracting image ${i + 1} of ${thumbnails.length}...`);
					console.log(`  🖱️ Clicking thumbnail ${i + 1}/${thumbnails.length}...`);
					thumb.click();
					await this.wait(300);
					const largeImage = document.querySelector("#ivLargeImage img");
					if (largeImage) {
						let imageUrl = largeImage.src;
						const dataOldHires = largeImage.getAttribute("data-old-hires");
						if (dataOldHires) imageUrl = dataOldHires;
						if (imageUrl && this.isValidImageUrl(imageUrl)) {
							const maxResUrl = this.getHighResUrl(imageUrl);
							if (!this.images.has(maxResUrl)) {
								this.images.add(maxResUrl);
								this.altMap.set(maxResUrl, `Product Image ${this.images.size}`);
								console.log(`  ✅ Extracted: ${maxResUrl.substring(0, 70)}...`);
							}
						}
					}
				} catch (error) {
					console.warn(`  ⚠️ Failed to extract from thumbnail ${i + 1}:`, error.message);
				}
			} finally {
				console.log("  Closing modal...");
				try {
					document.dispatchEvent(new KeyboardEvent("keydown", {
						key: "Escape",
						keyCode: 27
					}));
					const modalRoot = document.querySelector("[role=\"dialog\"][aria-modal=\"true\"], #a-popover-lgtbox, .a-popover-modal");
					const closeButton = modalRoot ? modalRoot.querySelector(".a-button-close, [data-action=\"a-popover-close\"]") : document.querySelector(".a-button-close[data-action=\"a-popover-close\"]");
					if (closeButton) closeButton.click();
					await this.wait(300);
					document.querySelectorAll([
						".a-popover-modal",
						"#a-popover-lgtbox",
						".a-popover-wrapper",
						"#ivLargeImage",
						".a-modal-scroller",
						".a-backdrop",
						".a-popover-backdrop",
						".a-popover-lightbox-backdrop",
						".a-popover-container",
						"[id^=\"a-popover-\"]",
						"[role=\"dialog\"][aria-modal=\"true\"]"
					].join(", ")).forEach((el) => {
						if (el) try {
							el.remove();
						} catch (e) {
							console.warn("  ⚠️ Failed to remove element:", e.message);
						}
					});
					const resetScroll = (el) => {
						if (el) {
							el.style.setProperty("overflow", "", "important");
							el.style.overflow = "";
							el.classList.remove("a-m-us", "a-modal-open", "a-m-overlay-active");
						}
					};
					resetScroll(document.body);
					resetScroll(document.documentElement);
					console.log("  💥 Force-removed Amazon modal overlays and restored scrolling.");
				} catch (e) {
					console.warn("  ⚠️ Error while trying to close modal:", e.message);
				}
			}
			console.log(`✅ Interactive extraction complete: ${this.images.size} images extracted`);
		}
		wait(ms) {
			return new Promise((resolve) => setTimeout(resolve, ms));
		}
		async waitForImageGalleryReady() {
			console.log("  ⏳ Waiting for image gallery to be ready...");
			const maxWaitTime = 5e3;
			const checkInterval = 200;
			const startTime = Date.now();
			while (Date.now() - startTime < maxWaitTime) {
				const mainImage = document.querySelector("#landingImage, #imgTagWrapperId img, #imgBlkFront");
				const thumbnailGallery = document.querySelector("#altImages, #imageBlock");
				const hasThumbnails = document.querySelectorAll("#altImages li img, .imageThumbnail").length > 0;
				if (mainImage && thumbnailGallery && hasThumbnails) {
					console.log("  ✓ Image gallery is ready");
					await this.wait(300);
					return;
				}
				await this.wait(checkInterval);
			}
			console.log("  ⚠️ Gallery readiness timeout - proceeding anyway");
		}
		async waitForPageLoad() {
			return new Promise((resolve) => {
				if (document.readyState === "complete") resolve();
				else window.addEventListener("load", resolve);
			});
		}
		async extractFromDOM() {
			console.log("🔍 Extracting MAIN product images from DOM...");
			[
				"#landingImage",
				"#imgTagWrapperId img",
				"#main-image-container img",
				"#imageBlock #altImages li img",
				".a-dynamic-image[data-old-hires]",
				"#imgBlkFront"
			].forEach((selector) => {
				const images = document.querySelectorAll(selector);
				console.log(`Checking selector "${selector}": found ${images.length} images`);
				images.forEach((img) => {
					const sources = [
						img.src,
						img.dataset.oldHires,
						img.dataset.aDynamicImage,
						img.dataset.src,
						img.getAttribute("data-src")
					];
					const altText = img.alt || "";
					sources.forEach((url) => {
						if (url && this.isValidImageUrl(url)) {
							this.images.add(url);
							if (altText) this.altMap.set(url, altText);
							console.log(`Found DOM image: ${url}`);
						}
					});
				});
			});
		}
		async extractFromJSONData() {
			console.log("🔍 Extracting from JSON data...");
			document.querySelectorAll("script[type=\"application/json\"], script:not([src])").forEach((script) => {
				try {
					const content = script.textContent || script.innerHTML;
					if (content && content.includes("amazon") && content.includes("images")) [
						/"hiRes":"([^"]+)"/g,
						/"large":"([^"]+)"/g,
						/"mainImage":"([^"]+)"/g,
						/"displayImage":"([^"]+)"/g,
						/"mainUrl":"([^"]+)"/g,
						/"thumb":"([^"]+)"/g,
						/"thumbnail":"([^"]+)"/g,
						/"gallery":"([^"]+)"/g,
						/"data-a-dynamic-image":"([^"]+)"/g
					].forEach((pattern) => {
						let match;
						while ((match = pattern.exec(content)) !== null) {
							let imageUrl = match[1];
							imageUrl = imageUrl.replace(/\\u002F/g, "/").replace(/\\/g, "").replace(/&amp;/g, "&");
							if (this.isValidImageUrl(imageUrl)) {
								this.images.add(imageUrl);
								console.log(`Found JSON image: ${imageUrl}`);
							}
						}
					});
				} catch (error) {
					console.warn("Error parsing script content:", error);
				}
			});
		}
		async extractComprehensive() {
			console.log("🔍 Extracting from main product data attributes...");
			const mainImageBlock = document.querySelector("#imageBlock, #dp-container, #main-image-container");
			if (!mainImageBlock) {
				console.log("No main image block found");
				return;
			}
			mainImageBlock.querySelectorAll("img[data-old-hires], img[data-a-dynamic-image]").forEach((img) => {
				const altText = img.alt || "";
				if (img.dataset.oldHires) {
					this.images.add(img.dataset.oldHires);
					if (altText) this.altMap.set(img.dataset.oldHires, altText);
					console.log(`Found main product image: ${img.dataset.oldHires}`);
				}
				if (img.dataset.aDynamicImage) try {
					const imageData = JSON.parse(img.dataset.aDynamicImage);
					for (const [url, dimensions] of Object.entries(imageData)) if (url && this.isValidImageUrl(url)) {
						this.images.add(url);
						if (altText) this.altMap.set(url, altText);
						console.log(`Found main dynamic image: ${url}`);
					}
				} catch (e) {
					console.warn("Error parsing data-a-dynamic-image JSON:", e);
				}
			});
		}
		async extractFallback() {
			console.log("🔍 Fallback extraction for main product images only...");
			document.querySelectorAll("#altImages, #imageBlock, #main-image-container").forEach((container) => {
				const images = container.querySelectorAll("img");
				console.log(`Found ${images.length} images in main container`);
				images.forEach((img, index) => {
					try {
						const sources = [
							img.src,
							img.dataset.oldHires,
							img.dataset.aDynamicImage,
							img.dataset.src,
							img.getAttribute("data-src")
						];
						const altText = img.alt || "";
						sources.forEach((url) => {
							if (url && this.isValidImageUrl(url)) {
								this.images.add(url);
								if (altText) this.altMap.set(url, altText);
								console.log(`Fallback found main image: ${url}`);
							}
						});
					} catch (e) {
						console.warn(`Error processing fallback image ${index}: `, e);
					}
				});
			});
		}
		transformToHighRes() {
			const originalUrls = Array.from(this.images);
			this.images.clear();
			originalUrls.forEach((url) => {
				const highResUrl = this.getHighResUrl(url);
				this.images.add(highResUrl);
				if (this.altMap.has(url)) this.altMap.set(highResUrl, this.altMap.get(url));
				console.log(`Transformed: ${url} -> ${highResUrl}`);
			});
		}
		getHighResUrl(originalUrl) {
			if (!originalUrl) return originalUrl;
			let highResUrl = originalUrl;
			if (highResUrl.includes("._")) highResUrl = `${highResUrl.split("._")[0]}${highResUrl.match(/\.(jpg|jpeg|png|webp)/i)?.[0] || ".jpg"}`;
			[
				{
					pattern: /\._[A-Z0-9]+_\./g,
					replacement: "_AC_SL1500_."
				},
				{
					pattern: /_AC_SX90_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SX300_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SX500_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SX1000_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SY90_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SY300_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SY500_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_SY1000_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_US\d+_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_U\d+_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_UL\d+_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_UX\d+_/g,
					replacement: "_AC_SL1500_"
				},
				{
					pattern: /_AC_UY\d+_/g,
					replacement: "_AC_SL1500_"
				}
			].forEach((transform) => {
				highResUrl = highResUrl.replace(transform.pattern, transform.replacement);
			});
			return highResUrl;
		}
		async validateImageQuality() {
			const imageUrls = Array.from(this.images);
			console.log(`Validating ${imageUrls.length} images for quality...`);
			const uniqueUrls = [...new Set(imageUrls)].slice(0, 20);
			console.log(`Processing ${uniqueUrls.length} unique images(limited to 20)`);
			let index = 0;
			for (const url of uniqueUrls) {
				index++;
				updateScrapeStatus(`Validating quality of image ${index} of ${uniqueUrls.length}...`);
				try {
					let isHighQuality = false;
					let contentType = "image/jpeg";
					let contentLength = "Unknown";
					if (this.isHighResUrl(url)) {
						isHighQuality = true;
						console.log(`✅ URL pattern indicates high - res: ${url}`);
					} else try {
						const response = await fetch(url, { method: "HEAD" });
						contentLength = response.headers.get("content-length");
						contentType = response.headers.get("content-type");
						isHighQuality = contentLength && parseInt(contentLength) > 5e4;
						if (isHighQuality) console.log(`✅ HEAD request confirms high - res: ${url}(${contentLength} bytes)`);
					} catch (headError) {
						console.log(`HEAD request failed for ${url}, using URL pattern validation`);
						isHighQuality = this.isHighResUrl(url);
					}
					const isImage = contentType && contentType.startsWith("image/");
					if (isHighQuality && isImage) {
						this.highQualityImages.push({
							url,
							size: contentLength,
							type: contentType,
							alt: this.getImageAlt(url)
						});
						console.log(`✅ Added high - quality image: ${url} `);
					} else console.log(`❌ Rejected image: ${url} (quality: ${isHighQuality}, isImage: ${isImage})`);
				} catch (error) {
					console.log(`Failed to validate image: ${url} `, error);
				}
			}
			console.log(`Validation complete.Found ${this.highQualityImages.length} high - quality images`);
		}
		getImageAlt(url) {
			if (this.altMap.has(url)) return this.sanitizeAltText(this.altMap.get(url));
			const img = document.querySelector(`img[src = "${url}"]`);
			const rawAlt = img ? img.alt || "Product Image" : "Product Image";
			return this.sanitizeAltText(rawAlt);
		}
		isValidImageUrl(url) {
			if (!url) return false;
			if (!url.includes("amazon") || !url.includes("images")) return false;
			const hasValidFormat = [
				".jpg",
				".jpeg",
				".png",
				".webp"
			].some((format) => url.toLowerCase().includes(format));
			const hasExcludedContent = [
				"sprite",
				"icon",
				"logo",
				"banner",
				"data:image",
				"badge",
				"button",
				"nav",
				"header",
				"footer",
				"review",
				"customer",
				"avatar",
				"profile",
				"transparent-pixel",
				"spacer",
				"loading",
				"prime",
				"shipping",
				"returns",
				"warranty",
				"video-thumb",
				"play-button",
				"overlay"
			].some((excluded) => url.toLowerCase().includes(excluded));
			const isLongEnoughUrl = url.length > 50;
			return hasValidFormat && !hasExcludedContent && url.startsWith("http") && isLongEnoughUrl;
		}
		isHighResUrl(url) {
			if (!url) return false;
			return [
				/_AC_SL\d+_/,
				/_AC_SX\d+_/,
				/_AC_SY\d+_/,
				/_AC_U\d+_/,
				/_AC_UL\d+_/,
				/_AC_UX\d+_/,
				/_AC_UY\d+_/,
				/\._[A-Z0-9]+_\./,
				/_AC_SL1500_/,
				/_AC_SL2000_/,
				/_AC_SL3000_/
			].some((pattern) => pattern.test(url));
		}
	};
	var showScrapeOverlay = (text) => {
		const overlay = document.getElementById("ss-scrape-overlay");
		const statusText = document.getElementById("ss-scrape-status-text");
		if (overlay) overlay.classList.add("active");
		if (statusText && text) statusText.textContent = text;
	};
	var updateScrapeStatus = (text) => {
		const statusText = document.getElementById("ss-scrape-status-text");
		if (statusText && text) statusText.textContent = text;
		try {
			chrome.runtime.sendMessage({
				action: "SCRAPE_PROGRESS",
				message: text
			});
		} catch (e) {}
	};
	var hideScrapeOverlay = () => {
		const overlay = document.getElementById("ss-scrape-overlay");
		if (overlay) overlay.classList.remove("active");
	};
	var extractor = new AmazonImageExtractor();
	async function isV2CompareModeEnabled() {
		return new Promise((resolve) => {
			chrome.storage.local.get(["imageExtractorV2CompareMode"], (result) => {
				resolve(result.imageExtractorV2CompareMode === true);
			});
		});
	}
	async function runV2Comparison(oldImages, context = "unknown") {
		if (!await isV2CompareModeEnabled()) return;
		if (typeof window.AmazonImageAdapter === "undefined" || typeof window.SSExtractionEngine === "undefined" || typeof window.SSImageSchema === "undefined") {
			console.warn("[SS-IMG-V2] V2 modules not loaded — cannot compare. Check manifest load order.");
			return;
		}
		const t0 = performance.now();
		let v2Images = [];
		let v2Error = null;
		let modalUsed = false;
		try {
			const adapter = new window.AmazonImageAdapter();
			const engine = new window.SSExtractionEngine();
			const oldOpenedModal = (oldImages || []).some((img) => img.source === "modal" || img._source === "modal");
			v2Images = await engine.extract(adapter, {
				minConfidentImages: 1,
				maxModalFallback: oldOpenedModal
			});
			modalUsed = v2Images.some((img) => img.source === "modal");
		} catch (err) {
			v2Error = err?.message || String(err);
			console.error("[SS-IMG-V2] V2 extractor error:", v2Error);
		}
		const t1 = performance.now();
		const oldCount = (oldImages || []).length;
		const v2Count = v2Images.length;
		const normalizer = window.SSImageNormalizer;
		const oldIds = new Set((oldImages || []).map((img) => normalizer ? normalizer.getBaseId(img.url || img, "amazon") : img.url || img).filter(Boolean));
		const v2Ids = new Set(v2Images.map((img) => img.id || (normalizer ? normalizer.getBaseId(img.url, "amazon") : img.url)).filter(Boolean));
		const missingInV2 = [...oldIds].filter((id) => !v2Ids.has(id));
		const extraInV2 = [...v2Ids].filter((id) => !oldIds.has(id));
		const sharedCount = [...oldIds].filter((id) => v2Ids.has(id)).length;
		const sourceBreakdown = {};
		v2Images.forEach((img) => {
			sourceBreakdown[img.source] = (sourceBreakdown[img.source] || 0) + 1;
		});
		const variationCount = v2Images.filter((img) => img.role === "variation").length;
		const report = {
			context,
			timestamp: (/* @__PURE__ */ new Date()).toISOString(),
			asin: extractor.currentASIN || window.location.pathname.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || "unknown",
			timingMs: Math.round(t1 - t0),
			oldCount,
			v2Count,
			sharedCount,
			missingInV2Count: missingInV2.length,
			extraInV2Count: extraInV2.length,
			missingInV2,
			extraInV2,
			sourceBreakdown,
			variationCount,
			modalUsed,
			v2Error,
			verdict: v2Error ? "V2_ERROR" : v2Count >= oldCount ? extraInV2.length > 0 ? "V2_BETTER" : "V2_EQUAL" : "V2_WORSE"
		};
		console.group("[SS-IMG-V2] Image Extractor Comparison");
		console.log("Context:  ", context);
		console.log("ASIN:     ", report.asin);
		console.log("Old count:", oldCount, "| V2 count:", v2Count, "| Shared:", sharedCount);
		console.log("Missing in V2 (" + missingInV2.length + "):", missingInV2);
		console.log("Extra in V2   (" + extraInV2.length + "):", extraInV2);
		console.log("V2 source breakdown:", sourceBreakdown);
		console.log("Variation images (V2):", variationCount);
		console.log("Modal used (V2):", modalUsed);
		console.log("V2 timing:", report.timingMs + "ms");
		console.log("Verdict:  ", report.verdict);
		if (v2Error) console.error("V2 error:", v2Error);
		console.groupEnd();
		chrome.storage.local.set({ imgV2LastComparison: report });
	}
	chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
		if (request.action === "extractImages") {
			showScrapeOverlay("Initializing image extraction...");
			extractor.extractAllImages().then((images) => {
				hideScrapeOverlay();
				runV2Comparison(images, "extractImages-message").catch(() => {});
				sendResponse({
					success: true,
					images
				});
			}).catch((error) => {
				hideScrapeOverlay();
				sendResponse({
					success: false,
					error: error.message
				});
			});
			return true;
		}
		if (request.action === "SCRAPE_PRODUCT_DATA") {
			console.log("📦 [ProductScraper] Received SCRAPE_PRODUCT_DATA request");
			try {
				const productData = scrapeFullProductData();
				chrome.storage.local.set({
					currentProduct: productData,
					productDataTimestamp: Date.now()
				});
				sendResponse({
					success: true,
					data: productData
				});
			} catch (error) {
				console.error("❌ [ProductScraper] Scrape error:", error);
				sendResponse({
					success: false,
					error: error.message
				});
			}
			return true;
		}
	});
	var scrapeAndDisplayInitialTitle = () => {
		const titleElement = document.getElementById("productTitle");
		if (!titleElement) return;
		const originalTitle = titleElement.innerText.trim();
		const titleDisplay = document.getElementById("ai-generated-title");
		const titleCounter = document.getElementById("ai-title-counter");
		if (titleDisplay) titleDisplay.innerText = originalTitle;
		if (titleCounter) titleCounter.textContent = `${originalTitle.length} characters`;
		console.log("✅ Initial title scraped and set safely:", originalTitle.substring(0, 30) + "...");
	};
	var renderGalleryFromUrls = async (urls = []) => {
		const galleryContainer = document.getElementById("snipe-image-gallery");
		if (!galleryContainer) return;
		galleryContainer.innerHTML = "";
		if (!urls.length) {
			const placeholder = document.createElement("div");
			placeholder.textContent = "No images available.";
			placeholder.style.cssText = "padding:20px;text-align:center;color:#666;";
			galleryContainer.appendChild(placeholder);
			return;
		}
		const settings = await chrome.storage.local.get(["autoWatermarkEnabled", "autoEditEnabled"]);
		const autoWatermarkEnabled = settings.autoEditEnabled || settings.autoWatermarkEnabled || false;
		const allImages = urls.map((url) => ({ url }));
		if (typeof ImageRenderer !== "undefined") await ImageRenderer.renderProcessedImages(galleryContainer, allImages, {
			processImage: async (url, index) => {
				if (index === 0 && autoWatermarkEnabled) return await processImageTo1600x1600(url);
				return await processImageOriginal(url);
			},
			onDelete: (index, container, url) => deleteImageFromStorage(index, container, url),
			onEdit: (index, url) => window.__SNIPE_OPEN_IMAGE_EDITOR__?.(url, index),
			getMetadata: (imageInfo, index) => `Image ${index + 1} | 1600x1600`,
			onProgress: (current, total) => console.log(`[renderGalleryFromUrls] ${current}/${total}`)
		});
		else for (let i = 0; i < allImages.length; i++) {
			const { url } = allImages[i];
			try {
				const processedUrl = i === 0 && autoWatermarkEnabled ? await processImageTo1600x1600(url) : await processImageOriginal(url);
				const imgEl = document.createElement("img");
				imgEl.src = processedUrl;
				imgEl.style.cssText = "max-width:120px;margin:4px;border-radius:4px;";
				imgEl.setAttribute("data-image-index", i);
				galleryContainer.appendChild(imgEl);
			} catch (e) {
				console.warn(`[renderGalleryFromUrls] image ${i} failed:`, e);
			}
		}
	};
	var scrapeAndDisplayImages = async () => {
		const galleryContainer = document.getElementById("snipe-image-gallery");
		if (!galleryContainer) return;
		console.log("Starting comprehensive image extraction...");
		showScrapeOverlay("Initializing image extraction...");
		const optiListBtn = document.getElementById("opti-list-btn");
		const downloadBtn = document.getElementById("download-images-btn");
		const refreshBtn = document.getElementById("refresh-images-btn");
		if (optiListBtn) {
			optiListBtn.disabled = true;
			optiListBtn.textContent = "Processing Images...";
		}
		if (downloadBtn) {
			downloadBtn.disabled = true;
			downloadBtn.textContent = "Processing Images...";
		}
		if (refreshBtn) {
			refreshBtn.disabled = true;
			refreshBtn.textContent = "Processing Images...";
		}
		if (!document.getElementById("sellersuit-scifi-styles")) {
			const scifiStyles = document.createElement("style");
			scifiStyles.id = "sellersuit-scifi-styles";
			scifiStyles.textContent = `
            @keyframes holographicScan {
                0% { background-position: 0% 0%; }
                100% { background-position: 0% 100%; }
            }
            @keyframes imageFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            .scifi-image-container {
                border-radius: 4px;
                opacity: 0;
                animation: imageFadeIn 0.4s ease-out forwards;
            }
            .scifi-loading-container {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 30px;
                background: linear-gradient(135deg, rgba(0,20,40,0.95) 0%, rgba(0,40,80,0.9) 100%);
                border: 2px solid rgba(0, 255, 255, 0.5);
                border-radius: 8px;
                animation: neonPulse 1.5s ease-in-out infinite;
                position: relative;
                overflow: hidden;
            }
            .scifi-loading-container::before {
                content: '';
                position: absolute;
                top: -50%;
                left: -50%;
                width: 200%;
                height: 200%;
                background: conic-gradient(from 0deg, transparent, rgba(0, 255, 255, 0.1), transparent 30%);
                animation: spin 3s linear infinite;
            }
            @keyframes spin {
                100% { transform: rotate(360deg); }
            }
            .scifi-loading-text {
                font-family: 'Courier New', monospace;
                font-size: 13px;
                color: #00ffff;
                text-shadow: 0 0 10px rgba(0, 255, 255, 0.8), 0 0 20px rgba(0, 255, 255, 0.4);
                letter-spacing: 2px;
                text-transform: uppercase;
                z-index: 2;
            }
            .scifi-progress-bar {
                width: 200px;
                height: 4px;
                background: rgba(0, 255, 255, 0.2);
                border-radius: 2px;
                margin-top: 15px;
                overflow: hidden;
                z-index: 2;
            }
            .scifi-progress-fill {
                height: 100%;
                background: linear-gradient(90deg, #00ffff, #00ff88, #00ffff);
                background-size: 200% 100%;
                animation: holographicScan 1s linear infinite;
                box-shadow: 0 0 10px rgba(0, 255, 255, 0.8);
            }
            .scifi-hex-grid {
                position: absolute;
                inset: 0;
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='49' viewBox='0 0 28 49'%3E%3Cg fill-rule='evenodd'%3E%3Cg fill='%2300ffff' fill-opacity='0.05'%3E%3Cpath d='M13.99 9.25l13 7.5v15l-13 7.5L1 31.75v-15l12.99-7.5zM3 17.9v12.7l10.99 6.34 11-6.35V17.9l-11-6.34L3 17.9zM0 15l12.98-7.5V0h-2v6.35L0 12.69v2.3zm0 18.5L12.98 41v8h-2v-6.85L0 35.81v-2.3zM15 0v7.5L27.99 15H28v-2.31h-.01L17 6.35V0h-2zm0 49v-8l12.99-7.5H28v2.31h-.01L17 42.15V49h-2z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E");
                pointer-events: none;
                z-index: 1;
            }
        `;
			document.head.appendChild(scifiStyles);
		}
		const loadingIndicator = document.createElement("div");
		loadingIndicator.className = "scifi-loading-container";
		loadingIndicator.id = "image-loading-indicator";
		loadingIndicator.innerHTML = `
        <div class="scifi-hex-grid"></div>
        <div class="scifi-loading-text">⟨ SCANNING PRODUCT DATA ⟩</div>
        <div class="scifi-progress-bar">
            <div class="scifi-progress-fill" style="width: 100%;"></div>
        </div>
    `;
		galleryContainer.appendChild(loadingIndicator);
		try {
			const allImages = await extractor.extractAllImages();
			runV2Comparison(allImages, "scrapeAndDisplayImages").catch(() => {});
			const existingLoadingIndicator = document.getElementById("image-loading-indicator");
			if (existingLoadingIndicator) existingLoadingIndicator.remove();
			const galleryEmpty = galleryContainer.querySelector(".gallery-empty");
			if (galleryEmpty) galleryEmpty.remove();
			if (allImages.length === 0) {
				const placeholder = document.createElement("div");
				placeholder.textContent = "No high-quality product images found. Please check if this is a valid Amazon product page.";
				placeholder.style.padding = "20px";
				placeholder.style.textAlign = "center";
				placeholder.style.color = "#666";
				galleryContainer.appendChild(placeholder);
				hideScrapeOverlay();
				return;
			}
			console.log(`Processing ${allImages.length} high-quality images with progressive rendering`);
			const settings = await chrome.storage.local.get(["autoWatermarkEnabled", "autoEditEnabled"]);
			const autoWatermarkEnabled = settings.autoEditEnabled || settings.autoWatermarkEnabled || false;
			console.log(`💧 Auto Watermark Enabled: ${autoWatermarkEnabled}`);
			if (typeof ImageRenderer !== "undefined") {
				await ImageRenderer.renderProcessedImages(galleryContainer, allImages, {
					processImage: async (url, index) => {
						if (index === 0 && autoWatermarkEnabled) {
							console.log("💧 Applying watermark to first image (Auto Watermark ON)");
							return await processImageTo1600x1600(url);
						}
						return await processImageOriginal(url);
					},
					onDelete: (index, container, url) => {
						deleteImageFromStorage(index, container, url);
					},
					onEdit: (index, url) => {
						window.__SNIPE_OPEN_IMAGE_EDITOR__?.(url, index);
					},
					getMetadata: (imageInfo, index) => {
						const sizeKB = imageInfo.size ? Math.round(parseInt(imageInfo.size) / 1024) + "KB" : "Unknown size";
						return `Image ${index + 1} | 1600x1600 | ${sizeKB}`;
					},
					onProgress: (current, total) => {
						console.log(`[Progressive] Rendered ${current}/${total} images`);
					}
				});
				console.log(`Successfully processed ${allImages.length} high-quality images with progressive rendering`);
			} else {
				console.log("[Fallback] Using vanilla progressive rendering");
				const BATCH_SIZE = 2;
				const BATCH_DELAY = 50;
				for (let batchStart = 0; batchStart < allImages.length; batchStart += BATCH_SIZE) {
					const batchEnd = Math.min(batchStart + BATCH_SIZE, allImages.length);
					const batchPromises = [];
					for (let i = batchStart; i < batchEnd; i++) batchPromises.push((async () => {
						const imageInfo = allImages[i];
						try {
							let processedImageUrl;
							if (i === 0 && autoWatermarkEnabled) processedImageUrl = await processImageTo1600x1600(imageInfo.url);
							else processedImageUrl = await processImageOriginal(imageInfo.url);
							return {
								imageInfo,
								processedImageUrl,
								index: i
							};
						} catch (error) {
							console.error(`Failed to process image ${i + 1}:`, error);
							return null;
						}
					})());
					const results = await Promise.all(batchPromises);
					const fragment = document.createDocumentFragment();
					for (const result of results) {
						if (!result) continue;
						const { imageInfo, processedImageUrl, index: i } = result;
						const imgContainer = document.createElement("div");
						imgContainer.className = "product-image-container scifi-image-container";
						imgContainer.style.cssText = "position:relative;display:inline-block;margin:5px;vertical-align:top;opacity:0;transform:translateY(8px);transition:opacity 0.3s ease, transform 0.3s ease;will-change:opacity,transform;contain:layout paint;";
						imgContainer.style.transitionDelay = `${(i - batchStart) * 80}ms`;
						imgContainer.setAttribute("data-image-index", i);
						const img = document.createElement("img");
						img.src = processedImageUrl;
						img.className = "product-image-1600";
						img.alt = imageInfo.alt || `Product image ${i + 1}`;
						img.title = `Product Image ${i + 1} - 1600x1600px`;
						img.loading = "lazy";
						img.decoding = "async";
						const overlay = document.createElement("div");
						overlay.style.cssText = "position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 0.15s ease;";
						imgContainer.addEventListener("mouseenter", () => {
							overlay.style.opacity = "1";
							overlay.style.pointerEvents = "auto";
						});
						imgContainer.addEventListener("mouseleave", () => {
							overlay.style.opacity = "0";
							overlay.style.pointerEvents = "none";
						});
						const deleteButton = document.createElement("button");
						deleteButton.innerHTML = "×";
						deleteButton.className = "image-delete-btn";
						deleteButton.style.cssText = "position:absolute;top:5px;right:5px;width:24px;height:24px;background:rgba(239,68,68,0.9);color:white;border:none;border-radius:50%;cursor:pointer;font-size:16px;font-weight:bold;display:flex;align-items:center;justify-content:center;z-index:10;transition:background 0.15s ease,transform 0.15s ease;";
						deleteButton.addEventListener("mouseenter", () => {
							deleteButton.style.background = "rgba(220,38,38,1)";
							deleteButton.style.transform = "scale(1.1)";
						});
						deleteButton.addEventListener("mouseleave", () => {
							deleteButton.style.background = "rgba(239,68,68,0.9)";
							deleteButton.style.transform = "scale(1)";
						});
						deleteButton.addEventListener("click", (e) => {
							e.stopPropagation();
							deleteImageFromStorage(i, imgContainer, processedImageUrl);
						});
						overlay.appendChild(deleteButton);
						const editBtn = document.createElement("button");
						editBtn.textContent = "✎";
						editBtn.className = "image-edit-btn";
						editBtn.style.cssText = "position:absolute;top:5px;left:5px;width:24px;height:24px;background:rgba(0,0,0,0.7);color:#fff;border:none;border-radius:4px;cursor:pointer;z-index:10;transition:background 0.15s ease;";
						editBtn.addEventListener("click", (e) => {
							e.stopPropagation();
							window.__SNIPE_OPEN_IMAGE_EDITOR__?.(img.src, i);
						});
						overlay.appendChild(editBtn);
						const metadataOverlay = document.createElement("div");
						metadataOverlay.className = "product-image-metadata";
						metadataOverlay.style.cssText = "position:absolute;bottom:0;left:0;right:0;background:rgba(0,0,0,0.75);color:white;padding:4px;font-size:10px;text-align:center;";
						metadataOverlay.textContent = `Image ${i + 1} | 1600x1600 | ${imageInfo.size ? Math.round(parseInt(imageInfo.size) / 1024) + "KB" : "Unknown size"}`;
						imgContainer.appendChild(img);
						imgContainer.appendChild(overlay);
						imgContainer.appendChild(metadataOverlay);
						fragment.appendChild(imgContainer);
					}
					galleryContainer.appendChild(fragment);
					requestAnimationFrame(() => {
						requestAnimationFrame(() => {
							for (const result of results) {
								if (!result) continue;
								const container = galleryContainer.querySelector(`[data-image-index="${result.index}"]`);
								if (container) {
									container.style.opacity = "1";
									container.style.transform = "translateY(0)";
								}
							}
						});
					});
					if (batchStart + BATCH_SIZE < allImages.length) await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY));
				}
				console.log(`Successfully processed ${allImages.length} high-quality images`);
			}
			if (optiListBtn) {
				optiListBtn.disabled = false;
				optiListBtn.textContent = "Upload";
			}
			if (downloadBtn) {
				downloadBtn.disabled = false;
				downloadBtn.textContent = "Download All Images";
			}
			if (refreshBtn) {
				refreshBtn.disabled = false;
				refreshBtn.textContent = "Refresh Images";
			}
			hideScrapeOverlay();
		} catch (error) {
			console.error("Error in comprehensive image extraction:", error);
			const existingLoadingIndicator = document.getElementById("image-loading-indicator");
			if (existingLoadingIndicator) existingLoadingIndicator.remove();
			if (optiListBtn) {
				optiListBtn.disabled = false;
				optiListBtn.textContent = "Upload";
			}
			if (downloadBtn) {
				downloadBtn.disabled = false;
				downloadBtn.textContent = "Download All Images";
			}
			if (refreshBtn) {
				refreshBtn.disabled = false;
				refreshBtn.textContent = "Refresh Images";
			}
			const errorMessage = document.createElement("div");
			errorMessage.textContent = "Error extracting images. Please try refreshing the page.";
			errorMessage.style.padding = "20px";
			errorMessage.style.textAlign = "center";
			errorMessage.style.color = "#ff0000";
			galleryContainer.appendChild(errorMessage);
			hideScrapeOverlay();
		}
	};
	var processImageOriginal = (imageUrl) => {
		return new Promise((resolve, reject) => {
			console.log(`🔍 processImageOriginal: Fetching original image - ${imageUrl.substring(0, 100)}...`);
			fetch(imageUrl).then((response) => response.blob()).then((blob) => {
				const reader = new FileReader();
				reader.onloadend = () => {
					console.log(`✅ processImageOriginal: Converted to Base64 (${reader.result.length} chars)`);
					resolve(reader.result);
				};
				reader.onerror = reject;
				reader.readAsDataURL(blob);
			}).catch((error) => {
				console.error("❌ processImageOriginal failed:", error);
				processImageTo1600x1600NoWatermark(imageUrl).then(resolve).catch(reject);
			});
		});
	};
	var processImageTo1600x1600NoWatermark = (imageUrl) => {
		return new Promise((resolve, reject) => {
			const sourceImage = new Image();
			sourceImage.crossOrigin = "Anonymous";
			const loadPromise = new Promise((res, rej) => {
				sourceImage.onload = res;
				sourceImage.onerror = () => rej(/* @__PURE__ */ new Error(`Failed to load image: ${imageUrl}`));
			});
			sourceImage.src = imageUrl;
			loadPromise.then(() => {
				const canvas = document.createElement("canvas");
				const ctx = canvas.getContext("2d");
				canvas.width = 1600;
				canvas.height = 1600;
				ctx.fillStyle = "#FFFFFF";
				ctx.fillRect(0, 0, 1600, 1600);
				const sourceAspect = sourceImage.naturalWidth / sourceImage.naturalHeight;
				const targetAspect = 1600 / 1600;
				let drawWidth, drawHeight, drawX, drawY;
				if (sourceAspect > targetAspect) {
					drawWidth = 1600;
					drawHeight = 1600 / sourceAspect;
					drawX = 0;
					drawY = (1600 - drawHeight) / 2;
				} else {
					drawHeight = 1600;
					drawWidth = 1600 * sourceAspect;
					drawX = (1600 - drawWidth) / 2;
					drawY = 0;
				}
				ctx.drawImage(sourceImage, drawX, drawY, drawWidth, drawHeight);
				resolve(canvas.toDataURL("image/jpeg", 1));
			}).catch(reject);
		});
	};
	var processImageTo1600x1600 = (imageUrl) => {
		return new Promise((resolve, reject) => {
			console.log(`🔍 processImageTo1600x1600: Processing image with watermark - ${imageUrl.substring(0, 100)}...`);
			const watermark = new Image();
			const sourceImage = new Image();
			sourceImage.crossOrigin = "Anonymous";
			const watermarkPromise = new Promise((res, rej) => {
				watermark.onload = res;
				watermark.onerror = () => rej(/* @__PURE__ */ new Error("Failed to load watermark"));
			});
			const sourcePromise = new Promise((res, rej) => {
				sourceImage.onload = res;
				sourceImage.onerror = () => rej(/* @__PURE__ */ new Error(`Failed to load image: ${imageUrl}`));
			});
			watermark.src = chrome.runtime.getURL("assets/watermark.png");
			sourceImage.src = imageUrl;
			Promise.all([watermarkPromise, sourcePromise]).then(() => {
				console.log(`✅ processImageTo1600x1600: Both images loaded successfully`);
				const canvas = document.createElement("canvas");
				const ctx = canvas.getContext("2d");
				canvas.width = 1600;
				canvas.height = 1600;
				ctx.fillStyle = "#FFFFFF";
				ctx.fillRect(0, 0, 1600, 1600);
				const sourceAspect = sourceImage.naturalWidth / sourceImage.naturalHeight;
				const targetAspect = 1600 / 1600;
				let drawWidth, drawHeight, drawX, drawY;
				if (sourceAspect > targetAspect) {
					drawWidth = 1600;
					drawHeight = 1600 / sourceAspect;
					drawX = 0;
					drawY = (1600 - drawHeight) / 2;
				} else {
					drawHeight = 1600;
					drawWidth = 1600 * sourceAspect;
					drawX = (1600 - drawWidth) / 2;
					drawY = 0;
				}
				ctx.drawImage(sourceImage, drawX, drawY, drawWidth, drawHeight);
				ctx.globalAlpha = 1;
				const padding = 20;
				const watermarkWidth = 1600 / 4;
				const watermarkHeight = watermark.naturalHeight / watermark.naturalWidth * watermarkWidth;
				const watermarkX = 1600 - watermarkWidth - padding;
				const watermarkY = 1600 - watermarkHeight - padding;
				ctx.drawImage(watermark, watermarkX, watermarkY, watermarkWidth, watermarkHeight);
				ctx.globalAlpha = 1;
				const dataUrl = canvas.toDataURL("image/jpeg", 1);
				console.log(`✅ processImageTo1600x1600: Generated Data URL (${dataUrl.substring(0, 50)}...)`);
				resolve(dataUrl);
			}).catch(reject);
		});
	};
	var storeWatermarkedImages = async () => {
		console.log("🔍 storeWatermarkedImages: Starting image storage process...");
		const galleryContainer = document.getElementById("snipe-image-gallery");
		if (!galleryContainer) {
			console.error("❌ storeWatermarkedImages: Gallery container not found");
			return;
		}
		console.log("✅ storeWatermarkedImages: Gallery container found");
		const images = galleryContainer.querySelectorAll(".product-image-1600");
		console.log(`🔍 storeWatermarkedImages: Found ${images.length} images in gallery`);
		const watermarkedDataUrls = [];
		for (let i = 0; i < images.length; i++) {
			const img = images[i];
			console.log(`🔍 storeWatermarkedImages: Processing image ${i + 1}/${images.length}`);
			console.log(`🔍 storeWatermarkedImages: Image src type: ${img.src ? img.src.startsWith("data:image") ? "Data URL" : "URL" : "No src"}`);
			if (img.src && img.src.startsWith("data:image")) if (img.src.length > 1e4) {
				watermarkedDataUrls.push(img.src);
				console.log(`✅ storeWatermarkedImages: Added scraped watermarked image ${i + 1} to storage array (${img.src.length} chars)`);
			} else console.log(`⚠️ storeWatermarkedImages: Image ${i + 1} is too small (${img.src.length} chars) - may not be properly watermarked, skipping`);
			else console.log(`⚠️ storeWatermarkedImages: Image ${i + 1} is not a Data URL, skipping`);
		}
		console.log(`🔍 storeWatermarkedImages: Total Data URLs collected: ${watermarkedDataUrls.length}`);
		if (watermarkedDataUrls.length > 0) {
			const totalCharCount = watermarkedDataUrls.reduce((sum, url) => sum + url.length, 0);
			console.log(`📊 storeWatermarkedImages: Estimated storage payload size: ${(totalCharCount / 1024 / 1024).toFixed(2)} MB`);
			if (totalCharCount > 9.5 * 1024 * 1024) {
				console.error(`❌ storeWatermarkedImages: Payload size of ${(totalCharCount / 1024 / 1024).toFixed(2)} MB exceeds the session storage quota (~10MB limit).`);
				alert(`⚠️ Error: The total size of edited/watermarked images is too large (${(totalCharCount / 1024 / 1024).toFixed(2)} MB). Please remove some images or reduce their complexity before proceeding.`);
				return;
			}
			try {
				await new Promise((resolve, reject) => {
					chrome.storage.session.set({ watermarkedImages: watermarkedDataUrls }, () => {
						if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
						else resolve();
					});
				});
				console.log(`✅ storeWatermarkedImages: Successfully stored ${watermarkedDataUrls.length} watermarked 1600x1600 images in Chrome session storage`);
				const verification = await chrome.storage.session.get(["watermarkedImages"]);
				console.log(`🔍 storeWatermarkedImages: Storage verification - ${verification.watermarkedImages?.length || 0} images in storage`);
				if (verification.watermarkedImages && verification.watermarkedImages.length > 0) {
					console.log("🔍 storeWatermarkedImages: Verifying stored images...");
					verification.watermarkedImages.forEach((imageData, index) => {
						if (imageData && imageData.startsWith("data:image")) console.log(`✅ storeWatermarkedImages: Image ${index + 1} is valid Data URL (${imageData.substring(0, 50)}...)`);
						else console.error(`❌ storeWatermarkedImages: Image ${index + 1} is not a valid Data URL`);
					});
				}
			} catch (error) {
				console.error("❌ storeWatermarkedImages: Failed to store images:", error);
				alert(`⚠️ Error storing images in session storage: ${error.message || error}`);
			}
		} else console.warn("⚠️ storeWatermarkedImages: No Data URLs found to store");
	};
	var deleteImageFromStorage = async (imageIndex, imgContainer, imageUrl) => {
		try {
			console.log(`Deleting image ${imageIndex + 1} from storage...`);
			const storedImages = (await chrome.storage.session.get(["watermarkedImages"])).watermarkedImages || [];
			if (storedImages.length > imageIndex) {
				storedImages.splice(imageIndex, 1);
				await new Promise((resolve, reject) => {
					chrome.storage.session.set({ watermarkedImages: storedImages }, () => {
						if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
						else resolve();
					});
				});
				console.log(`Image ${imageIndex + 1} deleted from session storage. ${storedImages.length} images remaining.`);
			}
			try {
				const prod = (await chrome.storage.local.get(["currentProduct"])).currentProduct;
				if (prod && Array.isArray(prod.images) && imageIndex >= 0 && imageIndex < prod.images.length) {
					prod.images.splice(imageIndex, 1);
					await chrome.storage.local.set({ currentProduct: prod });
					console.log(`Image ${imageIndex + 1} also removed from currentProduct.images`);
				}
			} catch (cpErr) {
				console.warn("Could not sync delete to currentProduct.images:", cpErr);
			}
			imgContainer.style.transition = "all 0.3s ease";
			imgContainer.style.transform = "scale(0)";
			imgContainer.style.opacity = "0";
			setTimeout(() => {
				imgContainer.remove();
				updateImageNumbers();
				console.log(`Image ${imageIndex + 1} removed from UI`);
			}, 300);
		} catch (error) {
			console.error("Error deleting image from storage:", error);
			alert("Failed to delete image. Please try again.");
		}
	};
	var updateImageNumbers = () => {
		const galleryContainer = document.getElementById("snipe-image-gallery");
		if (!galleryContainer) return;
		const imageContainers = galleryContainer.querySelectorAll(".product-image-container");
		imageContainers.forEach((container, index) => {
			const metadataOverlay = container.querySelector(".product-image-metadata");
			if (metadataOverlay) metadataOverlay.textContent = metadataOverlay.textContent.replace(/Image \d+/, `Image ${index + 1}`);
			container.setAttribute("data-image-index", index);
		});
		console.log(`Updated image numbers. ${imageContainers.length} images remaining.`);
	};
	var updateDescriptionCounterElements = () => {
		const descDisplay = document.getElementById("description-preview");
		const descCounter = document.querySelector(".ss-desc-counter");
		if (descDisplay && descCounter) {
			if (descDisplay.querySelector(".description-placeholder") || descDisplay.querySelector(".description-empty-state") || descDisplay.classList.contains("description-empty-state") || descDisplay.querySelector(".ss-desc-empty")) {
				descCounter.innerHTML = `0 / 5000 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="width: 12px; height: 12px; color: #22c55e;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
				return;
			}
			descCounter.innerHTML = `${(descDisplay.innerText || "").length} / 5000 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="width: 12px; height: 12px; color: #22c55e;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
		}
	};
	var addEventListenersToPanel = () => {
		const descDisplay = document.getElementById("description-preview");
		if (descDisplay) {
			descDisplay.addEventListener("input", () => {
				const currentHtml = descDisplay.innerHTML || "";
				updateDescriptionCounterElements();
				chrome.storage.local.set({ generatedDescription: currentHtml });
			});
			updateDescriptionCounterElements();
			new MutationObserver(() => {
				updateDescriptionCounterElements();
			}).observe(descDisplay, {
				childList: true,
				characterData: true,
				subtree: true
			});
		}
		const titleDisplay = document.getElementById("ai-generated-title");
		const titleCounter = document.getElementById("ai-title-counter");
		if (titleDisplay && titleCounter) titleDisplay.addEventListener("input", () => {
			const currentText = titleDisplay.innerText || "";
			if (typeof window._ssxUpdateTitleMeter === "function") window._ssxUpdateTitleMeter();
			else titleCounter.textContent = `${currentText.length} / 80 characters`;
			if (typeof window.SSListingDraft !== "undefined") window.SSListingDraft.patchDraft({
				title: currentText.replace(/\n/g, " ").trim(),
				title_source: "manual"
			}).catch(() => {});
		});
		const nightModeBtn = document.getElementById("panel-night-mode-btn");
		const restoreBtn = document.getElementById("panel-restore-btn");
		const setPanelMinimizedState = (isMinimized) => {
			const rootWrapper = document.getElementById("snipe-root-wrapper");
			if (!rootWrapper) return;
			rootWrapper.classList.toggle("panel-minimized", isMinimized);
		};
		if (!window.__sellerSuitPanelScrollBound) {
			window.__sellerSuitPanelScrollBound = true;
			let rafId = 0;
			const updatePanelOffset = () => {
				rafId = 0;
				const rootWrapper = document.getElementById("snipe-root-wrapper");
				if (!rootWrapper) return;
				const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
				const lift = Math.min(scrollY, 88);
				rootWrapper.style.setProperty("--ss-panel-scroll-offset", String(lift));
				rootWrapper.classList.toggle("ss-panel-scrolled", lift > 4);
			};
			const requestOffsetUpdate = () => {
				if (rafId) return;
				rafId = window.requestAnimationFrame(updatePanelOffset);
			};
			window.addEventListener("scroll", requestOffsetUpdate, { passive: true });
			window.addEventListener("resize", requestOffsetUpdate);
			updatePanelOffset();
		}
		if (nightModeBtn) nightModeBtn.addEventListener("click", () => {
			const rootWrapper = document.getElementById("snipe-root-wrapper");
			if (rootWrapper) rootWrapper.classList.toggle("ss-dark-mode");
			else document.body.classList.toggle("ss-dark-mode");
		});
		const minimizeBtn = document.getElementById("panel-minimize-btn");
		if (minimizeBtn) minimizeBtn.addEventListener("click", () => {
			setPanelMinimizedState(true);
		});
		if (restoreBtn) restoreBtn.addEventListener("click", () => {
			setPanelMinimizedState(false);
		});
		const closeBtn = document.getElementById("panel-close-btn");
		if (closeBtn) closeBtn.addEventListener("click", () => {
			const rootWrapper = document.getElementById("snipe-root-wrapper");
			if (rootWrapper) {
				rootWrapper.remove();
				uiInjected = false;
				chrome.storage.local.get("panelSource", (d) => {
					if (d.panelSource === "sidebar") chrome.runtime.sendMessage({ action: "OPEN_SIDE_PANEL" });
					chrome.storage.local.remove("panelSource");
				});
				const startBtn = document.getElementById("initial-list-button") || document.querySelector(".floating-snipe-btn");
				if (startBtn) startBtn.style.display = "flex";
			}
		});
		const snipeTitleBtn = document.getElementById("snipe-title-btn");
		if (snipeTitleBtn) {
			snipeTitleBtn.addEventListener("click", async () => {
				const generateAITitlesBtn = document.getElementById("generate-ai-titles-btn");
				if (generateAITitlesBtn) generateAITitlesBtn.click();
				else {
					console.warn("⚠️ Generate AI Titles button not found");
					window.UIHelper?.showToast?.("AI title generation not available", "warning");
				}
			});
			console.log("✅ Snipe Title button listener added (auto-triggers AI generation)");
		}
		const generateAITitlesBtn = document.getElementById("generate-ai-titles-btn");
		if (generateAITitlesBtn) {
			generateAITitlesBtn.addEventListener("click", async () => {
				const completeData = scrapeCompleteProductData();
				if (!completeData.title) {
					window.UIHelper?.showToast?.("No product title found on page", "error");
					return;
				}
				const originalContent = generateAITitlesBtn.innerHTML;
				generateAITitlesBtn.disabled = true;
				generateAITitlesBtn.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin-animation">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                </svg>
                Generating...
            `;
				try {
					const bgResp = await new Promise((resolve, reject) => {
						chrome.runtime.sendMessage({
							action: "GENERATE_AI_TITLES",
							productData: {
								title: completeData.title,
								description: completeData.description,
								category: Array.isArray(completeData.category) ? completeData.category.join(" > ") : completeData.category,
								brand: completeData.brand,
								price: completeData.price,
								specifications: completeData.specifications,
								bulletPoints: completeData.bulletPoints
							}
						}, (response) => {
							const err = chrome.runtime.lastError;
							if (err) return reject(new Error(err.message || "Background message failed"));
							resolve(response);
						});
					});
					console.log("📥 BG RESPONSE (GENERATE_AI_TITLES):", bgResp);
					if (!bgResp?.success) throw new Error(bgResp?.error || "Failed to generate titles");
					if (bgResp.titles && bgResp.titles.length > 0) {
						const titles = bgResp.titles;
						console.log("🎯 AI Titles generated:", titles);
						const titlesToSave = titles.map((t, i) => typeof t === "object" ? t.title : t);
						await chrome.storage.local.set({ savedTitles: titlesToSave });
						if (titlesToSave.length > 0 && typeof window.SSListingDraft !== "undefined") window.SSListingDraft.patchDraft({
							title: titlesToSave[0],
							title_source: "ai"
						}).catch(() => {});
						if (typeof window !== "undefined" && window.UIHelper && typeof window.UIHelper.renderInlineTitles === "function") window.UIHelper.renderInlineTitles(titles);
						else if (typeof UIHelper !== "undefined" && typeof UIHelper.renderInlineTitles === "function") UIHelper.renderInlineTitles(titles);
						else console.error("❌ UIHelper.renderInlineTitles is not available globally");
						titlesToSave.forEach((titleValue, index) => {
							const textarea = document.getElementById(`ai-title-${index + 1}`);
							if (textarea) {
								textarea.value = titleValue || "";
								textarea.style.height = "auto";
								textarea.style.height = textarea.scrollHeight + "px";
								const counter = document.getElementById(`title-counter-${index + 1}`);
								if (counter) counter.textContent = (titleValue || "").length;
								const row = textarea.closest(".title-row");
								if (row) {
									row.classList.remove("title-generating", "title-row-empty");
									row.classList.add("title-generated");
								}
							}
						});
						window.UIHelper?.showToast?.(`AI titles generated using ${bgResp.provider || "Lovable AI"}!`, "success");
					} else throw new Error("No titles returned");
				} catch (error) {
					console.error("❌ Error generating AI titles:", error);
					window.UIHelper?.showToast?.(error.message || "Failed to generate AI titles", "error");
				} finally {
					generateAITitlesBtn.disabled = false;
					generateAITitlesBtn.innerHTML = originalContent;
				}
			});
			console.log("✅ Generate AI Titles button listener added");
		}
		const generateDescriptionBtn = document.getElementById("generate-description-btn");
		const descriptionPreviewEl = document.getElementById("description-preview");
		const copyDescriptionBtn = document.getElementById("copy-description-btn");
		const pasteDescriptionBtn = document.getElementById("paste-description-btn");
		let lastGeneratedDescription = "";
		let activeGenerationToken = null;
		if (generateDescriptionBtn) {
			generateDescriptionBtn.addEventListener("click", async () => {
				const currentToken = Date.now().toString();
				activeGenerationToken = currentToken;
				const originalContent = generateDescriptionBtn.innerHTML;
				generateDescriptionBtn.disabled = true;
				if (descriptionPreviewEl) descriptionPreviewEl.innerHTML = `
                    <div class="description-placeholder">
                        <div class="spinner-small"></div>
                        <span>Scraping product data (see console) ...</span>
                    </div>
                `;
				try {
					console.log("═══════════════════════════════════════════════════════");
					console.log("🔍 DEBUG: ExtensionConfig Check");
					console.log("═══════════════════════════════════════════════════════");
					console.log("ExtensionConfig exists:", typeof ExtensionConfig !== "undefined");
					console.log("SUPABASE_FUNCTIONS URL:", ExtensionConfig?.URLS?.SUPABASE_FUNCTIONS);
					console.log("SUPABASE_ANON Key (first 20 chars):", ExtensionConfig?.API_KEYS?.SUPABASE_ANON?.substring(0, 20) + "...");
					console.log("═══════════════════════════════════════════════════════");
					const productData = scrapeFullProductData();
					console.log("═══════════════════════════════════════════════════════");
					if (typeof ExtensionConfig !== "undefined" && ExtensionConfig.FEATURES.DEBUG_MODE) {
						console.log("📦 DESCRIPTION [PROD GUARDED]: FULL SCRAPED PRODUCT DATA");
						console.log("DATA:", productData);
					}
					console.log("═══════════════════════════════════════════════════════");
					if (!productData?.title) throw new Error("No product title found. Open an Amazon product page (not search results).");
					if (descriptionPreviewEl) descriptionPreviewEl.innerHTML = `
                        <div class="description-placeholder">
                            <div class="spinner-small"></div>
                            <span>Refining with AI prompt...</span>
                        </div>
                    `;
					const bgResp = await new Promise((resolve, reject) => {
						chrome.runtime.sendMessage({
							action: "GENERATE_DESCRIPTION",
							productData
						}, (response) => {
							const err = chrome.runtime.lastError;
							if (err) return reject(new Error(err.message || "Background message failed"));
							resolve(response);
						});
					});
					console.log("═══════════════════════════════════════════════════════");
					console.log("📥 BG RESPONSE (GENERATE_DESCRIPTION)");
					console.log("═══════════════════════════════════════════════════════");
					console.log(bgResp);
					console.log("═══════════════════════════════════════════════════════");
					if (activeGenerationToken !== currentToken) {
						console.log("Discarding late description response for old context");
						return;
					}
					if (!bgResp?.success) throw new Error(bgResp?.error || "Failed to generate description");
					if (!bgResp?.description) throw new Error("No description returned");
					lastGeneratedDescription = bgResp.description;
					if (descriptionPreviewEl) if (window.UIHelper && typeof window.UIHelper.streamDescription === "function") window.UIHelper.streamDescription(lastGeneratedDescription);
					else descriptionPreviewEl.innerHTML = _ssSanitizeHtml(lastGeneratedDescription);
					if (copyDescriptionBtn) copyDescriptionBtn.disabled = false;
					if (pasteDescriptionBtn) pasteDescriptionBtn.disabled = true;
					chrome.storage.local.set({
						generatedDescription: lastGeneratedDescription,
						selectedEbayDescription: lastGeneratedDescription,
						selectedDescriptionTimestamp: Date.now()
					});
					if (typeof window.SSListingDraft !== "undefined") window.SSListingDraft.patchDraft({
						description: lastGeneratedDescription,
						description_source: "ai"
					}).catch(() => {});
					if (bgResp.title) {
						console.log("🎯 AI Title generated with description:", bgResp.title);
						const titleStore = await chrome.storage.local.get([
							"selectedEbayTitle",
							"selectedTitleTimestamp",
							"savedTitles"
						]);
						const thirtyMinutesAgo = Date.now() - 1800 * 1e3;
						const keepExistingTitle = titleStore.selectedTitleTimestamp && titleStore.selectedTitleTimestamp >= thirtyMinutesAgo && titleStore.selectedEbayTitle && titleStore.selectedEbayTitle.trim() !== "";
						const mergedTitles = Array.isArray(titleStore.savedTitles) ? titleStore.savedTitles.slice() : [];
						if (!mergedTitles.includes(bgResp.title)) mergedTitles.unshift(bgResp.title);
						if (keepExistingTitle) {
							await chrome.storage.local.set({ savedTitles: mergedTitles });
							console.log("📋 Keeping fresh selected title; bonus title merged into savedTitles");
						} else {
							await chrome.storage.local.set({
								selectedEbayTitle: bgResp.title,
								savedTitles: mergedTitles,
								selectedTitleTimestamp: Date.now(),
								generatedAt: Date.now()
							});
							if (typeof window.SSListingDraft !== "undefined") window.SSListingDraft.patchDraft({
								title: bgResp.title,
								title_source: "ai"
							}).catch(() => {});
							const titleDisplay = document.getElementById("ai-generated-title");
							const titleCounter = document.getElementById("ai-title-counter");
							const extTitle = document.getElementById("ext-title");
							if (titleDisplay) {
								titleDisplay.classList.add("has-title");
								titleDisplay.innerText = bgResp.title;
								if (titleCounter) titleCounter.innerHTML = `${bgResp.title.length} / 80 chars <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>`;
							}
							if (extTitle) extTitle.value = bgResp.title;
						}
					}
					window.UIHelper?.showToast?.(`Listing content generated using ${bgResp.provider || "AI"}!`, "success");
					console.log("✅ AI Description generated:", {
						provider: bgResp.provider,
						model: bgResp.model,
						length: bgResp.length
					});
				} catch (err) {
					console.error("═══════════════════════════════════════════════════════");
					console.error("❌ ERROR GENERATING AI DESCRIPTION");
					console.error("═══════════════════════════════════════════════════════");
					console.error("Error type:", err.name);
					console.error("Error message:", err.message);
					console.error("Error stack:", err.stack);
					console.error("Full error object:", err);
					console.error("═══════════════════════════════════════════════════════");
					let errorMessage = err?.message || "Failed to generate description";
					let isNetworkError = err.name === "TypeError" && err.message === "Failed to fetch";
					let isRateLimitError = errorMessage.includes("Rate limit") || errorMessage.includes("429");
					let isCreditsError = errorMessage.includes("credits") || errorMessage.includes("402");
					let displayHtml = "";
					if (isNetworkError) displayHtml = `
                        <div style="text-align: left; padding: 15px;">
                            <strong style="color: #dc2626; font-size: 14px;">⚠️ Network Error</strong>
                            <p style="margin: 10px 0; font-size: 13px; color: #374151;">
                                Could not connect to the AI service. Please check your internet connection and try again.
                            </p>
                            <p style="font-size: 11px; color: #6b7280; margin: 5px 0 0 0;">
                                💡 If the problem persists, the service may be temporarily unavailable.
                            </p>
                        </div>
                    `;
					else if (isRateLimitError) displayHtml = `
                        <div style="text-align: left; padding: 15px;">
                            <strong style="color: #f59e0b; font-size: 14px;">⏳ Rate Limit Exceeded</strong>
                            <p style="margin: 10px 0; font-size: 13px; color: #374151;">
                                ${errorMessage.includes("OpenAI API key") || errorMessage.includes("Admin") ? errorMessage : "Too many requests. Please wait a moment and try again."}
                            </p>
                            <p style="font-size: 11px; color: #6b7280; margin: 5px 0 0 0;">
                                💡 For unthrottled access, add your OpenAI API key in Admin → Extension Settings.
                            </p>
                        </div>
                    `;
					else if (isCreditsError) displayHtml = `
                        <div style="text-align: left; padding: 15px;">
                            <strong style="color: #dc2626; font-size: 14px;">💳 AI Credits Exhausted</strong>
                            <p style="margin: 10px 0; font-size: 13px; color: #374151;">
                                ${errorMessage.includes("OpenAI API key") || errorMessage.includes("Admin") ? errorMessage : "Your AI credits have been used up. Please add more credits to continue."}
                            </p>
                            <p style="font-size: 11px; color: #6b7280; margin: 5px 0 0 0;">
                                💡 Add your OpenAI API key in Admin → Extension Settings to bypass the AI gateway.
                            </p>
                        </div>
                    `;
					else displayHtml = `
                        <div class="description-placeholder" style="color: #dc2626;">
                            <span>${errorMessage}</span>
                        </div>
                    `;
					if (descriptionPreviewEl) descriptionPreviewEl.innerHTML = _ssSanitizeHtml(displayHtml);
					window.UIHelper?.showToast?.(errorMessage, "error");
				} finally {
					generateDescriptionBtn.disabled = false;
					generateDescriptionBtn.innerHTML = originalContent;
				}
			});
			console.log("✅ Generate AI Description button listener added");
		}
		if (copyDescriptionBtn) {
			copyDescriptionBtn.addEventListener("click", async () => {
				const text = lastGeneratedDescription || (await chrome.storage.local.get("generatedDescription"))?.generatedDescription || "";
				if (!text) {
					window.UIHelper?.showToast?.("No description to copy", "warning");
					return;
				}
				try {
					await navigator.clipboard.writeText(text);
					window.UIHelper?.showToast?.("Description copied (HTML)!", "success");
				} catch (e) {
					console.error("❌ Copy description failed:", e);
					window.UIHelper?.showToast?.("Copy failed", "error");
				}
			});
			console.log("✅ Copy Description button listener added");
		}
		const scrapePreviewBtn = document.getElementById("scrape-preview-btn");
		const scrapeDrawer = document.getElementById("scrape-preview-drawer");
		const scrapeDrawerCloseBtn = document.getElementById("scrape-drawer-close-btn");
		const scrapeDrawerOverlay = scrapeDrawer?.querySelector(".scrape-drawer-overlay");
		const scrapeRefreshBtn = document.getElementById("scrape-refresh-btn");
		const scrapeCopyJsonBtn = document.getElementById("scrape-copy-json-btn");
		const scrapeSummaryEl = document.getElementById("scrape-summary");
		const scrapeJsonEl = document.getElementById("scrape-json-preview");
		let lastScrapedData = null;
		const syntaxHighlightJSON = (json) => {
			if (typeof json !== "string") json = JSON.stringify(json, null, 2);
			return json.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?)/g, (match) => {
				let cls = "json-string";
				if (/:$/.test(match)) {
					cls = "json-key";
					match = match.replace(/:$/, "") + ":";
				}
				return `<span class="${cls}">${match}</span>`;
			}).replace(/\b(true|false)\b/g, "<span class=\"json-boolean\">$1</span>").replace(/\bnull\b/g, "<span class=\"json-null\">null</span>").replace(/\b(\d+)\b/g, "<span class=\"json-number\">$1</span>");
		};
		const updateScrapeSummary = (data) => {
			if (!scrapeSummaryEl) return;
			scrapeSummaryEl.innerHTML = [
				{
					label: "Title",
					value: data.title ? data.title.substring(0, 40) + (data.title.length > 40 ? "..." : "") : "Not found",
					status: data.title ? "success" : "error"
				},
				{
					label: "Brand",
					value: data.brand || "Not found",
					status: data.brand ? "success" : "warning"
				},
				{
					label: "Price",
					value: data.price || "Not found",
					status: data.price ? "success" : "warning"
				},
				{
					label: "Bullet Points",
					value: `${data.bulletPoints?.length || 0} items`,
					status: data.bulletPoints?.length > 0 ? "success" : "warning"
				},
				{
					label: "Description",
					value: data.description ? `${data.description.length} chars` : "Not found",
					status: data.description ? "success" : "warning"
				},
				{
					label: "Specifications",
					value: `${Object.keys(data.specifications || {}).length} items`,
					status: Object.keys(data.specifications || {}).length > 0 ? "success" : "warning"
				}
			].map((c) => `
            <div class="scrape-summary-card">
                <div class="label">${_ssEscapeText(c.label)}</div>
                <div class="value ${_ssEscapeText(c.status)}">${_ssEscapeText(c.value)}</div>
            </div>
        `).join("");
		};
		const doScrapePreview = () => {
			const data = scrapeFullProductData();
			lastScrapedData = data;
			updateScrapeSummary(data);
			if (scrapeJsonEl) scrapeJsonEl.innerHTML = syntaxHighlightJSON(data);
			console.log("═══════════════════════════════════════════════════════");
			if (typeof ExtensionConfig !== "undefined" && ExtensionConfig.FEATURES.DEBUG_MODE) {
				console.log("📋 SCRAPE PREVIEW [PROD GUARDED]: Full scraped data");
				console.log("SCRAPE_DATA:", data);
			}
			console.log("═══════════════════════════════════════════════════════");
		};
		const openScrapeDrawer = () => {
			if (scrapeDrawer) {
				scrapeDrawer.style.display = "flex";
				doScrapePreview();
			}
		};
		const closeScrapeDrawer = () => {
			if (scrapeDrawer) scrapeDrawer.style.display = "none";
		};
		if (scrapePreviewBtn) {
			scrapePreviewBtn.addEventListener("click", openScrapeDrawer);
			console.log("✅ Scrape Preview button listener added");
		}
		if (scrapeDrawerCloseBtn) scrapeDrawerCloseBtn.addEventListener("click", closeScrapeDrawer);
		if (scrapeDrawerOverlay) scrapeDrawerOverlay.addEventListener("click", closeScrapeDrawer);
		if (scrapeRefreshBtn) scrapeRefreshBtn.addEventListener("click", doScrapePreview);
		if (scrapeCopyJsonBtn) scrapeCopyJsonBtn.addEventListener("click", async () => {
			if (!lastScrapedData) {
				window.UIHelper?.showToast?.("No data to copy", "warning");
				return;
			}
			try {
				await navigator.clipboard.writeText(JSON.stringify(lastScrapedData, null, 2));
				window.UIHelper?.showToast?.("JSON copied to clipboard!", "success");
			} catch (e) {
				console.error("❌ Copy JSON failed:", e);
				window.UIHelper?.showToast?.("Copy failed", "error");
			}
		});
		document.querySelectorAll("#snipe-title-list .title-row").forEach((row) => {
			row.addEventListener("click", (e) => {
				if (e.target.closest(".btn-copy-title") || e.target.closest(".title-input")) return;
				selectTitleRow(row);
			});
		});
		console.log("✅ Title row selection listeners added");
		document.querySelectorAll(".btn-copy-title").forEach((btn) => {
			btn.addEventListener("click", () => {
				const targetId = btn.dataset.target;
				const input = document.getElementById(targetId);
				if (input && input.value) UIHelper?.copyToClipboard?.(input.value);
				else window.UIHelper?.showToast?.("No title to copy", "warning");
			});
		});
		const optiListBtn = document.getElementById("opti-list-btn");
		if (optiListBtn) {
			optiListBtn.addEventListener("click", async () => {
				chrome.runtime.sendMessage({ action: "CHECK_AUTH" }, async (authResponse) => {
					if (!authResponse || !authResponse.success) {
						console.warn("🔐 Auth Check Failed or Redirected by Background");
						return;
					}
					const selectedRow = document.querySelector("#snipe-title-list .title-row.selected");
					const aiTitleDisplay = document.getElementById("ai-generated-title");
					const hasAiTitle = aiTitleDisplay && (aiTitleDisplay.classList.contains("has-title") || aiTitleDisplay.innerText.trim().length > 0 && aiTitleDisplay.innerText !== "Click \"Generate\" to create optimized eBay title...");
					if (selectedRow || hasAiTitle) {
						const btn = document.getElementById("opti-list-btn");
						btn.disabled = true;
						btn.textContent = "Processing...";
						try {
							if (typeof getProductDataForExport === "function") {
								const freshData = await getProductDataForExport();
								const aiTitleDisplay = document.getElementById("ai-generated-title");
								const isDefaultText = (text) => text.includes("Click \"Generate\"");
								if (aiTitleDisplay && !isDefaultText(aiTitleDisplay.innerText)) {
									freshData.title = aiTitleDisplay.innerText.trim();
									console.log("🔄 Opti-List: Auto-updated export data with AI Title:", freshData.title);
								}
								await chrome.storage.local.set({ copyButtonData: freshData });
								console.log("✅ Opti-List: Auto-saved fresh data to storage");
							}
						} catch (syncError) {
							console.error("⚠️ Opti-List: Auto-sync failed, using existing storage", syncError);
						}
						try {
							console.log("═══════════════════════════════════════════════════════");
							console.log("📋 OPTI-LIST: RETRIEVING SAVED COPY BUTTON DATA");
							console.log("═══════════════════════════════════════════════════════");
							const exportData = (await chrome.storage.local.get("copyButtonData")).copyButtonData;
							if (!exportData) {
								console.warn("⚠️ WARNING: No saved Copy button data found!");
								console.warn("   Please click Copy button first to save the data.");
								alert("⚠️ No saved data found!\n\nPlease click the Copy button first to save the product data.");
								btn.disabled = false;
								btn.textContent = "Upload";
								return;
							}
							console.log("═══════════════════════════════════════════════════════");
							console.log("📊 RETRIEVED COPY BUTTON DATA FROM STORAGE:");
							console.log("═══════════════════════════════════════════════════════");
							console.log("   Timestamp:", exportData.timestamp);
							console.log("   Title:", exportData.title);
							console.log("   SKU:", exportData.sku);
							console.log("   Sell Price (calculated):", exportData.sellPrice);
							console.log("   Amazon Price:", exportData.amazonPrice);
							console.log("   Amazon Link:", exportData.amazonLink);
							console.log("═══════════════════════════════════════════════════════");
							if (!exportData.title || exportData.title === "No title selected") {
								console.warn("⚠️ WARNING: No title in saved data!");
								alert("⚠️ No title in saved data!\n\nPlease click Copy button again after selecting a title.");
								btn.disabled = false;
								btn.textContent = "Upload";
								return;
							}
							if (!exportData.sku || exportData.sku === "No SKU") {
								console.warn("⚠️ WARNING: No SKU in saved data!");
								alert("⚠️ No SKU in saved data!\n\nPlease click Copy button again after generating a SKU.");
								btn.disabled = false;
								btn.textContent = "Upload";
								return;
							}
							if (exportData.sellPrice === "No price" || !exportData.sellPrice) {
								console.warn("⚠️ WARNING: No calculated price in saved data!");
								alert("⚠️ No calculated price in saved data!\n\nPlease click Copy button again after calculating the price.");
								btn.disabled = false;
								btn.textContent = "Upload";
								return;
							}
							const titleStorage = await chrome.storage.local.get(["selectedEbayTitle", "selectedTitleTimestamp"]);
							const thirtyMinutesAgo = Date.now() - 1800 * 1e3;
							const useSelectedTitle = titleStorage.selectedTitleTimestamp && titleStorage.selectedTitleTimestamp >= thirtyMinutesAgo && titleStorage.selectedEbayTitle && titleStorage.selectedEbayTitle.trim() !== "";
							let selectedTitle;
							if (useSelectedTitle) {
								selectedTitle = titleStorage.selectedEbayTitle;
								console.log("📋 [Opti-List] Using selected AI title from popup:", selectedTitle);
							} else {
								selectedTitle = exportData.title;
								console.log("📋 [Opti-List] Using title from Copy button data:", selectedTitle);
							}
							exportData.sku;
							exportData.sellPrice;
							const productDetails = scrapeProductDetails();
							await storeWatermarkedImages();
							console.log("═══════════════════════════════════════════════════════");
							console.log("🔍 Verifying image storage before navigation...");
							console.log("═══════════════════════════════════════════════════════");
							const storedImages = (await chrome.storage.session.get(["watermarkedImages"])).watermarkedImages || [];
							console.log(`📸 Storage verification: Found ${storedImages.length} images in storage`);
							if (storedImages.length === 0) {
								console.error("═══════════════════════════════════════════════════════");
								console.error("❌ CRITICAL: No images found in storage after storeWatermarkedImages()!");
								console.error("═══════════════════════════════════════════════════════");
								btn.disabled = false;
								btn.textContent = "❌ No Images - Try Again";
								alert("⚠️ Error: Images were not stored properly. Please try again or check console for details.");
								return;
							} else {
								console.log("✅ Image storage verification passed - proceeding to eBay");
								if (storedImages[0]) {
									const firstImageSize = storedImages[0].length;
									console.log(`📊 First image: ${firstImageSize} chars, is Data URL: ${storedImages[0].startsWith("data:image")}`);
								}
							}
							console.log("═══════════════════════════════════════════════════════");
							const sellPriceStr = exportData.sellPrice === "No price" ? "0" : String(exportData.sellPrice);
							const amazonPrice = exportData.amazonPrice === "No price found" ? "0" : String(exportData.amazonPrice);
							const ebayProduct = {
								title: selectedTitle,
								title_source: useSelectedTitle ? "ai" : "scraped",
								price: amazonPrice,
								finalPrice: sellPriceStr,
								supplierPrice: amazonPrice,
								price_source: "calculated",
								images: [],
								asin: exportData.asin || exportData.sku,
								url: exportData.amazonLink || "",
								description: productDetails.description || "",
								description_source: "scraped",
								specs: {
									...productDetails.brand ? { Brand: productDetails.brand } : {},
									...productDetails.model ? { "Model Number": productDetails.model } : {},
									...productDetails.color ? { Color: productDetails.color } : {},
									...productDetails.dimensions ? { Dimensions: productDetails.dimensions } : {},
									...productDetails.weight ? { Weight: productDetails.weight } : {}
								},
								ebaySku: exportData.sku,
								sku_source: "generated",
								amazonPrice,
								useStoredWatermarkedImages: true
							};
							chrome.runtime.sendMessage({
								action: "import_ebay",
								product: ebayProduct,
								uploadType: "classic"
							});
							btn.textContent = "✅ Opening eBay…";
							setTimeout(() => {
								btn.disabled = false;
								btn.textContent = "Upload";
							}, 3e3);
						} catch (error) {
							console.error("Error in Opti-List process:", error);
							btn.disabled = false;
							btn.textContent = "Upload";
						}
					} else alert("Please select a title first.");
				});
			});
			console.log("✅ Opti-List button listener added");
		}
		const copyBtn = document.getElementById("copy-btn");
		if (copyBtn) {
			copyBtn.addEventListener("click", async () => {
				try {
					console.log("═══════════════════════════════════════════════════════");
					console.log("📋 COPY BUTTON CLICKED - STARTING DATA COLLECTION");
					console.log("═══════════════════════════════════════════════════════");
					const productData = await getProductDataForExport();
					console.log("═══════════════════════════════════════════════════════");
					console.log("📊 PRODUCT DATA COLLECTED:");
					console.log("═══════════════════════════════════════════════════════");
					console.log("   Timestamp:", productData.timestamp);
					console.log("   Title:", productData.title);
					console.log("   SKU:", productData.sku);
					console.log("   Sell Price (calculated):", productData.sellPrice);
					console.log("   Amazon Price:", productData.amazonPrice);
					console.log("   Amazon Link:", productData.amazonLink);
					console.log("═══════════════════════════════════════════════════════");
					if (productData.sellPrice === "No price" || !productData.sellPrice) {
						console.warn("⚠️ WARNING: No calculated price found!");
						console.warn("   Please calculate the price first using the calculator.");
						alert("⚠️ No calculated price found!\n\nPlease calculate the price first using the calculator (💰 Calculator or 💲 Quick Calculate button).");
						return;
					}
					const tabSeparatedData = formatDataForCopy(productData);
					console.log("📋 Tab-separated data to copy:");
					if (typeof ExtensionConfig !== "undefined" && ExtensionConfig.FEATURES.DEBUG_MODE) console.log(tabSeparatedData);
					console.log("═══════════════════════════════════════════════════════");
					await navigator.clipboard.writeText(tabSeparatedData);
					await chrome.storage.local.set({ copyButtonData: productData });
					console.log("💾 Copy button data saved to storage for Opti-List");
					const originalText = copyBtn.textContent;
					copyBtn.textContent = "✅ Copied!";
					copyBtn.style.background = "#28a745";
					setTimeout(() => {
						copyBtn.textContent = originalText;
						copyBtn.style.background = "";
					}, 2e3);
					console.log("✅ Data successfully copied to clipboard and saved!");
				} catch (error) {
					console.error("═══════════════════════════════════════════════════════");
					console.error("❌ ERROR COPYING DATA:");
					console.error("═══════════════════════════════════════════════════════");
					console.error("Error:", error);
					console.error("Error message:", error.message);
					console.error("Error stack:", error.stack);
					console.error("═══════════════════════════════════════════════════════");
					alert("Failed to copy data to clipboard. Please check the console for details.");
				}
			});
			console.log("✅ Copy button listener added");
		}
		const titleList = document.getElementById("snipe-title-list");
		if (titleList) {
			titleList.addEventListener("click", (e) => {
				const row = e.target.closest(".title-row");
				if (row) {
					document.querySelectorAll("#snipe-title-list .title-row").forEach((r) => r.classList.remove("selected"));
					row.classList.add("selected");
				}
			});
			console.log("✅ Title selection listener added");
		}
		const downloadBtn = document.getElementById("download-images-btn");
		if (downloadBtn) {
			downloadBtn.addEventListener("click", () => {
				downloadAllImages();
				console.log("✅ Download images button clicked");
			});
			console.log("✅ Download images button listener added");
		}
		const refreshBtn = document.getElementById("refresh-images-btn");
		if (refreshBtn) {
			refreshBtn.addEventListener("click", () => {
				const galleryContainer = document.getElementById("snipe-image-gallery");
				if (galleryContainer) galleryContainer.innerHTML = "";
				scrapeAndDisplayImages();
				console.log("✅ Refresh images button clicked");
			});
			console.log("✅ Refresh images button listener added");
		}
		const generateSkuBtn = document.getElementById("generate-sku-btn");
		if (generateSkuBtn) {
			generateSkuBtn.addEventListener("click", async () => {
				await generateSKU();
			});
			console.log("✅ SKU Generator button listener added");
		}
		loadSKUSettings();
		chrome.storage.onChanged.addListener((changes, namespace) => {
			if (namespace === "sync" && (changes.selectedSKU || changes.autoSkuEnabled)) {
				console.log("🔄 SKU settings changed, reloading...");
				loadSKUSettings();
			}
		});
		chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
			if (message.type === "SKU_SETTINGS_UPDATED") {
				console.log("📨 SKU settings update received:", message.data);
				loadSKUSettings();
			}
		});
		const calculatorBtn = document.getElementById("calculator-btn");
		if (calculatorBtn) {
			calculatorBtn.addEventListener("click", () => {
				openCalculator();
				console.log("✅ Calculator button clicked");
			});
			console.log("✅ Calculator button listener added");
		}
		const quickCalcBtn = document.getElementById("quick-calc-btn");
		if (quickCalcBtn) {
			quickCalcBtn.addEventListener("click", () => {
				quickCalculate();
				console.log("✅ Quick Calculate button clicked");
			});
			console.log("✅ Quick Calculate button listener added");
		}
		const priceInput = document.querySelector(".price-field input");
		const skuInput = document.getElementById("sku-input");
		if (priceInput) {
			priceInput.addEventListener("input", validatePriceInput);
			priceInput.addEventListener("blur", validatePriceInput);
			priceInput.addEventListener("input", () => {
				if (!priceInput._ssCalcFill && typeof window.SSListingDraft !== "undefined") {
					const fp = parseFloat(priceInput.value);
					if (!isNaN(fp) && fp > 0) window.SSListingDraft.patchDraft({
						price_source: "manual",
						pricing: { finalPrice: fp }
					}).catch(() => {});
				}
			});
		}
		const sellItForEl = document.getElementById("sell-it-for-input");
		if (sellItForEl && sellItForEl !== priceInput) sellItForEl.addEventListener("input", () => {
			if (!sellItForEl._ssCalcFill && typeof window.SSListingDraft !== "undefined") {
				const fp = parseFloat(sellItForEl.value);
				if (!isNaN(fp) && fp > 0) window.SSListingDraft.patchDraft({
					price_source: "manual",
					pricing: { finalPrice: fp }
				}).catch(() => {});
			}
		});
		if (skuInput) {
			skuInput.addEventListener("focus", () => {
				if (!skuInput.value) {
					skuInput.style.backgroundColor = "#fff3cd";
					skuInput.style.borderColor = "#ffc107";
				}
			});
			skuInput.addEventListener("input", () => {
				if (!skuInput._ssAutoSku && typeof window.SSListingDraft !== "undefined") {
					const sku = skuInput.value.trim();
					if (sku) window.SSListingDraft.patchDraft({
						sku,
						sku_source: "manual"
					}).catch(() => {});
				}
			});
		}
		window.checkStoredSku = () => {
			chrome.storage.local.get(["ebaySku"], (result) => {
				console.log("🔍 Checking stored SKU:", result);
				if (result.ebaySku) {
					console.log("✅ SKU found in storage:", result.ebaySku);
					alert(`SKU in storage: ${result.ebaySku}`);
				} else {
					console.log("❌ No SKU found in storage");
					alert("No SKU found in storage");
				}
			});
		};
		window.clearStoredSku = () => {
			chrome.storage.local.remove(["ebaySku"], () => {
				console.log("🧹 SKU cleared from storage");
				alert("SKU cleared from storage");
			});
		};
	};
	var downloadAllImages = () => {
		console.log("Starting download of all images...");
		const galleryContainer = document.getElementById("snipe-image-gallery");
		if (!galleryContainer) {
			console.error("Image gallery not found");
			return;
		}
		const images = galleryContainer.querySelectorAll(".product-image-1600");
		if (images.length === 0) {
			alert("No images found to download. Please scrape images first.");
			return;
		}
		console.log(`Found ${images.length} images to download`);
		if (typeof JSZip !== "undefined") downloadImagesAsZip(images);
		else downloadImagesIndividually(images);
	};
	var downloadImagesIndividually = (images) => {
		images.forEach((img, index) => {
			try {
				const link = document.createElement("a");
				link.download = `product-image-${index + 1}-1600x1600.jpg`;
				link.href = img.src;
				link.click();
				console.log(`Downloaded image ${index + 1}`);
			} catch (error) {
				console.error(`Failed to download image ${index + 1}:`, error);
			}
		});
		setTimeout(() => {
			console.log("All images download initiated");
		}, 100);
	};
	var downloadImagesAsZip = (images) => {
		const zip = new JSZip();
		const folder = zip.folder("product-images");
		images.forEach((img, index) => {
			try {
				const canvas = document.createElement("canvas");
				const ctx = canvas.getContext("2d");
				const tempImg = new Image();
				tempImg.onload = () => {
					canvas.width = tempImg.width;
					canvas.height = tempImg.height;
					ctx.drawImage(tempImg, 0, 0);
					canvas.toBlob((blob) => {
						folder.file(`product-image-${index + 1}-1600x1600.jpg`, blob);
						if (index === images.length - 1) zip.generateAsync({ type: "blob" }).then((content) => {
							const link = document.createElement("a");
							link.download = "product-images-1600x1600.zip";
							link.href = URL.createObjectURL(content);
							link.click();
							console.log("ZIP file downloaded");
						});
					}, "image/jpeg", .9);
				};
				tempImg.src = img.src;
			} catch (error) {
				console.error(`Failed to add image ${index + 1} to ZIP:`, error);
			}
		});
	};
	function openCalculator() {
		console.log("🔍 Opening calculator...");
		const popup = document.getElementById("calculator-popup");
		if (popup) {
			popup.style.display = "flex";
			console.log("✅ Calculator popup displayed");
			loadCalculatorValues();
			const amazonPriceInput = document.getElementById("supplier-price");
			if (amazonPriceInput) {
				const scrapedPrice = scrapeAmazonPrice();
				if (scrapedPrice !== "No price found") {
					amazonPriceInput.value = scrapedPrice;
					console.log("💰 Auto-filled Amazon price:", scrapedPrice);
				} else console.log("⚠️ No fresh Amazon price scraped on open");
			}
			calculatePrice();
			console.log("✅ Calculator opened successfully");
		} else console.error("❌ Calculator popup not found");
	}
	function closeCalculator() {
		console.log("🔍 Closing calculator...");
		const popup = document.getElementById("calculator-popup");
		if (popup) {
			popup.style.display = "none";
			console.log("✅ Calculator closed");
		} else console.error("❌ Calculator popup not found for closing");
	}
	function loadCalculatorValues() {
		try {
			const savedValues = JSON.parse(localStorage.getItem("calculatorValues") || "{}");
			[
				"tax-percent",
				"tracking-fee",
				"ebay-fee-percent",
				"promo-fee-percent",
				"desired-profit",
				"payment-fixed-fee"
			].forEach((fieldId) => {
				const input = document.getElementById(fieldId);
				if (input && savedValues[fieldId] !== void 0) input.value = savedValues[fieldId];
			});
		} catch (e) {
			console.error("Error loading calculator values:", e);
		}
	}
	function saveCalculatorValues() {
		try {
			const values = {};
			[
				"tax-percent",
				"tracking-fee",
				"ebay-fee-percent",
				"promo-fee-percent",
				"desired-profit",
				"payment-fixed-fee"
			].forEach((fieldId) => {
				const input = document.getElementById(fieldId);
				if (input && input.value !== "") values[fieldId] = input.value;
			});
			localStorage.setItem("calculatorValues", JSON.stringify(values));
			try {
				chrome.storage.local.set({ calculatorValues: values });
			} catch (_) {}
		} catch (e) {
			console.error("Error saving calculator values:", e);
		}
	}
	function quickCalculate() {
		console.log("⚡ Quick calculating...");
		const savedValues = JSON.parse(localStorage.getItem("calculatorValues") || "{}");
		let amazonPrice = 0;
		const scrapedPrice = scrapeAmazonPrice();
		if (scrapedPrice !== "No price found") {
			amazonPrice = parseFloat(scrapedPrice);
			console.log("💰 Using scraped Amazon price for quick calc:", amazonPrice);
		} else {
			console.log("⚠️ Scrape failed, quick calc skipped (waiting for price)");
			const sellItForInput = document.getElementById("sell-it-for-input");
			if (sellItForInput && !sellItForInput.value) sellItForInput.placeholder = "No price found";
			return;
		}
		const parseVal = (val, def) => {
			const parsed = parseFloat(val);
			return isNaN(parsed) ? def : parsed;
		};
		const taxPercent = parseVal(savedValues["tax-percent"], 9);
		const trackingFee = parseVal(savedValues["tracking-fee"], .2);
		const ebayFeePercent = parseVal(savedValues["ebay-fee-percent"], 20);
		const promoFeePercent = parseVal(savedValues["promo-fee-percent"], 10);
		const desiredProfit = parseVal(savedValues["desired-profit"], 0);
		const paymentFixedFee = parseVal(savedValues["payment-fixed-fee"], .3);
		if (typeof calculateSellingPrice !== "function") {
			console.error("calculateSellingPrice is not defined");
			return;
		}
		const result = calculateSellingPrice({
			sourcePrice: amazonPrice,
			taxPercent,
			trackingFee,
			ebayFeePercent,
			promoFeePercent,
			desiredProfit,
			paymentFixedFee
		});
		if (!result) return;
		const sellItForInput = document.getElementById("sell-it-for-input") || document.querySelector("input[aria-label*=\"Sell it for\" i]") || document.querySelector(".price-field input[type=\"text\"]") || document.querySelector("input[placeholder*=\"Sell it for\" i]");
		if (sellItForInput) {
			sellItForInput._ssCalcFill = true;
			sellItForInput.value = result.finalPrice.toFixed(2);
			sellItForInput.style.backgroundColor = "#e8f5e8";
			sellItForInput.style.borderColor = "#4caf50";
			if (typeof window.SSListingDraft !== "undefined") window.SSListingDraft.patchDraft({
				pricing: {
					finalPrice: result.finalPrice,
					rawPrice: amazonPrice
				},
				price_source: "calculated"
			}).catch(() => {});
			setTimeout(() => {
				sellItForInput.style.backgroundColor = "";
				sellItForInput.style.borderColor = "";
				sellItForInput._ssCalcFill = false;
			}, 1500);
			console.log("💰 Quick calculated price:", result.finalPrice.toFixed(2));
		} else console.error("❌ Sell it for input not found");
	}
	function calculatePrice() {
		console.log("🧮 Starting price calculation...");
		const amazonPrice = parseFloat(document.getElementById("supplier-price").value) || 0;
		const taxPercent = parseFloat(document.getElementById("tax-percent").value) || 0;
		const trackingFee = parseFloat(document.getElementById("tracking-fee").value) || 0;
		const ebayFeePercent = parseFloat(document.getElementById("ebay-fee-percent").value) || 0;
		const promoFeePercent = parseFloat(document.getElementById("promo-fee-percent").value) || 0;
		const desiredProfit = parseFloat(document.getElementById("desired-profit").value) || 0;
		const paymentFixedFee = parseFloat(document.getElementById("payment-fixed-fee").value) || 0;
		console.log("📊 Input values:", {
			amazonPrice,
			taxPercent,
			trackingFee,
			ebayFeePercent,
			promoFeePercent,
			desiredProfit,
			paymentFixedFee
		});
		if (amazonPrice <= 0) {
			const resultDiv = document.getElementById("calculator-result");
			if (resultDiv) resultDiv.style.display = "none";
			updateBreakdownDisplay(null);
			console.log("⚠️ No valid Amazon price entered yet");
			return;
		}
		if (typeof calculateSellingPrice !== "function") {
			console.error("calculateSellingPrice is not defined");
			return;
		}
		const result = calculateSellingPrice({
			sourcePrice: amazonPrice,
			taxPercent,
			trackingFee,
			ebayFeePercent,
			promoFeePercent,
			desiredProfit,
			paymentFixedFee
		});
		if (!result) return;
		const resultDiv = document.getElementById("calculator-result");
		const priceDiv = document.getElementById("final-price");
		if (resultDiv && priceDiv) {
			priceDiv.textContent = `$${result.finalPrice.toFixed(2)}`;
			resultDiv.style.display = "block";
		}
		const sellItForInput = document.getElementById("sell-it-for-input") || document.querySelector("input[aria-label*=\"Sell it for\" i]") || document.querySelector(".price-field input[type=\"text\"]") || document.querySelector("input[placeholder*=\"Sell it for\" i]");
		if (sellItForInput) {
			sellItForInput.value = result.finalPrice.toFixed(2);
			sellItForInput.style.backgroundColor = "#e8f5e8";
			sellItForInput.style.borderColor = "#4caf50";
			setTimeout(() => {
				sellItForInput.style.backgroundColor = "";
				sellItForInput.style.borderColor = "";
			}, 1500);
		}
		updateBreakdownDisplay(result);
		saveCalculatorValues();
		console.log("💰 Price calculated:", result.finalPrice.toFixed(2));
	}
	function updateBreakdownDisplay(result) {
		const breakdownDiv = document.getElementById("calculator-breakdown");
		if (!breakdownDiv) return;
		if (!result) {
			breakdownDiv.style.display = "none";
			return;
		}
		breakdownDiv.style.display = "flex";
		const setVal = (id, text, color) => {
			const el = document.getElementById(id);
			if (el) {
				el.textContent = text;
				el.style.color = color || "";
			}
		};
		setVal("bd-source", `$${result.breakdown.sourcePrice.toFixed(2)}`);
		setVal("bd-tax", `$${result.breakdown.taxAmount.toFixed(2)}`);
		setVal("bd-tracking", `$${result.breakdown.trackingFee.toFixed(2)}`);
		setVal("bd-payment", `$${result.breakdown.paymentFixedFee.toFixed(2)}`);
		setVal("bd-ebay", `$${result.breakdown.ebayFee.toFixed(2)}`);
		setVal("bd-promo", `$${result.breakdown.promoFee.toFixed(2)}`);
		const profitColor = result.netProfit >= 0 ? "#22c55e" : "#ef4444";
		setVal("bd-profit", `$${result.netProfit.toFixed(2)}`, profitColor);
		setVal("bd-roi", `${result.roi}%`, profitColor);
		setVal("bd-margin", `${result.margin}%`, profitColor);
	}
	function addCalculatorEventListeners() {
		const popup = document.getElementById("calculator-popup");
		if (!popup) return;
		const closeBtn = document.getElementById("calculator-close-btn");
		if (closeBtn) {
			closeBtn.addEventListener("click", closeCalculator);
			console.log("✅ Calculator close button listener added");
		}
		const overlay = popup.querySelector(".calculator-overlay");
		if (overlay) {
			overlay.addEventListener("click", closeCalculator);
			console.log("✅ Calculator overlay listener added");
		}
		const calculateBtn = document.getElementById("calculate-btn");
		if (calculateBtn) {
			calculateBtn.addEventListener("click", calculatePrice);
			console.log("✅ Calculator calculate button listener added");
		}
		let calculateTimeout;
		popup.querySelectorAll("input[type=\"number\"]").forEach((input) => {
			input.addEventListener("input", () => {
				clearTimeout(calculateTimeout);
				calculateTimeout = setTimeout(() => {
					calculatePrice();
				}, 300);
			});
			input.addEventListener("input", validatePriceInput);
		});
		console.log("✅ Calculator input listeners added");
	}
	function validatePriceInput(event) {
		const input = event.target;
		const value = parseFloat(input.value);
		if (isNaN(value) || value < 0) {
			input.style.backgroundColor = "#f8d7da";
			input.style.borderColor = "#dc3545";
			input.style.color = "#721c24";
		} else {
			input.style.backgroundColor = "#d4edda";
			input.style.borderColor = "#28a745";
			input.style.color = "#155724";
		}
	}
	window.testCalculator = function() {
		console.log("🧪 Testing calculator...");
		const popup = document.getElementById("calculator-popup");
		const button = document.getElementById("calculator-btn");
		console.log("Calculator popup exists:", !!popup);
		console.log("Calculator button exists:", !!button);
		if (button) {
			console.log("🔍 Calculator button found, testing click...");
			button.click();
		} else console.error("❌ Calculator button not found");
	};
	async function getProductDataForExport() {
		const storageData = await chrome.storage.local.get(["selectedEbayTitle", "selectedTitleTimestamp"]);
		const thirtyMinutesAgo = Date.now() - 1800 * 1e3;
		const selectedTitleIsRecent = storageData.selectedTitleTimestamp && storageData.selectedTitleTimestamp >= thirtyMinutesAgo;
		let title = "";
		if (selectedTitleIsRecent && storageData.selectedEbayTitle && storageData.selectedEbayTitle.trim() !== "") {
			title = storageData.selectedEbayTitle;
			console.log("📋 [getProductDataForExport] Using selected AI title from popup:", title);
		} else {
			const selectedRow = document.querySelector("#snipe-title-list .title-row.selected");
			title = selectedRow ? selectedRow.dataset.title : "No title selected";
			console.log("📋 [getProductDataForExport] Using title from panel row:", title);
		}
		const sku = document.getElementById("sku-input")?.value || "No SKU";
		const priceInput = document.getElementById("sell-it-for-input") || document.querySelector(".price-field input[type=\"text\"]") || document.querySelector("input[aria-label*=\"Sell it for\" i]") || document.querySelector(".price-field input");
		const finalPriceElement = document.getElementById("final-price");
		let sellPrice = "No price";
		if (priceInput && priceInput.value && priceInput.value.trim() !== "") {
			sellPrice = priceInput.value.trim();
			console.log("✅ Found price from input field:", sellPrice);
		} else if (finalPriceElement && finalPriceElement.textContent) {
			const priceMatch = finalPriceElement.textContent.trim().match(/[\d.]+/);
			if (priceMatch) {
				sellPrice = priceMatch[0];
				console.log("✅ Found price from final-price element:", sellPrice);
			}
		} else console.warn("⚠️ No calculated price found. Please calculate price first.");
		const amazonPrice = scrapeAmazonPrice();
		const amazonLink = window.location.href;
		return {
			timestamp: (/* @__PURE__ */ new Date()).toLocaleString(),
			title,
			sku,
			sellPrice,
			amazonPrice,
			amazonLink
		};
	}
	function scrapeAmazonPrice() {
		console.log("🔍 Starting Amazon price scraping...");
		const containerSelectors = [
			"#corePriceDisplay_desktop_feature_div",
			"#corePrice_desktop",
			"#booksHeaderSection",
			"#apex_desktop",
			"#centerCol",
			"#buybox",
			"#mediaTab_content_landing"
		];
		const priceSelectors = [
			".a-price-whole",
			".a-price .a-offscreen",
			".a-price-range .a-offscreen",
			"#priceblock_dealprice",
			"#priceblock_ourprice",
			".apexPriceToPay .a-offscreen",
			"[data-asin-price]"
		];
		for (const containerSel of containerSelectors) {
			const container = document.querySelector(containerSel);
			if (container) {
				console.log(`🔍 Scoping price search inside container: "${containerSel}"`);
				const wholePriceElement = container.querySelector(".a-price-whole");
				const decimalPriceElement = container.querySelector(".a-price-fraction");
				if (wholePriceElement && decimalPriceElement) {
					const wholePart = wholePriceElement.textContent?.replace(/[^\d]/g, "") || "";
					const decimalPart = decimalPriceElement.textContent?.replace(/[^\d]/g, "") || "";
					if (wholePart && decimalPart) {
						const fullPrice = parseFloat(`${wholePart}.${decimalPart}`);
						if (!isNaN(fullPrice) && fullPrice > 0) {
							console.log("✅ Scoped split price found:", fullPrice);
							return fullPrice.toFixed(2);
						}
					}
				}
				for (const selector of priceSelectors) {
					const priceElement = container.querySelector(selector);
					if (priceElement) {
						let priceText = priceElement.textContent || priceElement.innerText;
						priceText = priceText.replace(/[^\d.,]/g, "").replace(/,/g, "");
						const priceMatch = priceText.match(/(\d+\.?\d*)/);
						if (priceMatch) {
							const price = parseFloat(priceMatch[1]);
							if (!isNaN(price) && price > 0) {
								console.log(`✅ Scoped price found via "${selector}":`, price);
								return price.toFixed(2);
							}
						}
					}
				}
			}
		}
		console.log("🔄 Container search failed. Trying document-wide selectors...");
		const wholePriceElement = document.querySelector(".a-price-whole");
		const decimalPriceElement = document.querySelector(".a-price-fraction");
		if (wholePriceElement && decimalPriceElement) {
			const wholePart = wholePriceElement.textContent?.replace(/[^\d]/g, "") || "";
			const decimalPart = decimalPriceElement.textContent?.replace(/[^\d]/g, "") || "";
			if (wholePart && decimalPart) {
				const fullPrice = parseFloat(`${wholePart}.${decimalPart}`);
				if (!isNaN(fullPrice) && fullPrice > 0) {
					console.log("✅ Document split price format found:", fullPrice);
					return fullPrice.toFixed(2);
				}
			}
		}
		for (let i = 0; i < priceSelectors.length; i++) {
			const selector = priceSelectors[i];
			const priceElement = document.querySelector(selector);
			if (priceElement) {
				let priceText = priceElement.textContent || priceElement.innerText;
				priceText = priceText.replace(/[^\d.,]/g, "").replace(/,/g, "");
				const priceMatch = priceText.match(/(\d+\.?\d*)/);
				if (priceMatch) {
					const price = parseFloat(priceMatch[1]);
					if (!isNaN(price) && price > 0) {
						console.log("✅ Document price scraped successfully:", price);
						return price.toFixed(2);
					}
				}
			}
			const parentContainer = priceElement?.closest(".a-price, .a-price-range, .apexPriceToPay, [class*=\"price\"]");
			if (parentContainer) {
				const fullPriceText = parentContainer.textContent || parentContainer.innerText;
				for (const pattern of [
					/\$(\d+\.\d{2})/,
					/(\d+\.\d{2})/,
					/\$(\d+\.\d{1})/,
					/(\d+\.\d{1})/,
					/\$(\d+)/,
					/(\d+)/
				]) {
					const match = fullPriceText.match(pattern);
					if (match) {
						const price = parseFloat(match[1]);
						if (!isNaN(price) && price > 0) {
							console.log("✅ Document parent price found:", price);
							return price.toFixed(2);
						}
					}
				}
			}
		}
		console.log("⚠️ Could not scrape Amazon price from any selector");
		console.log("🔍 Available price elements on page:");
		document.querySelectorAll("[class*=\"price\"], [id*=\"price\"], [class*=\"cost\"], [id*=\"cost\"]").forEach((el, index) => {
			if (index < 5) console.log(`   Element ${index + 1}:`, el.className, el.id, el.textContent?.substring(0, 50));
		});
		console.log("🔄 Trying fallback price detection...");
		const allText = document.body.innerText;
		for (const pattern of [
			/\$(\d+\.\d{2})/g,
			/(\d+\.\d{2})/g,
			/\$(\d+\.\d{1})/g,
			/(\d+\.\d{1})/g,
			/\$(\d+)/g,
			/(\d+)/g
		]) {
			const matches = [...allText.matchAll(pattern)];
			if (matches.length > 0) for (const match of matches) {
				const price = parseFloat(match[1]);
				if (price > .01 && price < 1e4) {
					console.log("✅ Fallback price found:", price);
					return price.toFixed(2);
				}
			}
		}
		return "No price found";
	}
	function formatDataForCopy(data) {
		return `${data.timestamp}\t${data.title}\t${data.sku}\t${data.sellPrice}\t${data.amazonPrice}\t${data.amazonLink}`;
	}
	async function loadSKUSettings() {
		try {
			console.log("📥 Loading SKU settings (Admin Config)...");
			chrome.storage.local.get([
				"sku_mode",
				"sku_prefix",
				"sku_random_suffix"
			], async (result) => {
				const mode = result.sku_mode || "asin";
				const prefix = result.sku_prefix || "";
				const useSuffix = result.sku_random_suffix === "true";
				console.log("📊 SKU settings loaded:", {
					mode,
					prefix,
					useSuffix
				});
				let generatedSku = "";
				if (mode === "asin") generatedSku = getASIN() || "NO-ASIN";
				else if (mode === "title") {
					const words = (document.getElementById("productTitle")?.innerText.trim() || "").replace(/[^a-zA-Z0-9 ]/g, "").split(" ");
					generatedSku = (words[0]?.substring(0, 4) || "") + (words[1]?.substring(0, 4) || "");
					if (generatedSku.length < 3) generatedSku = "ITEM";
					generatedSku = generatedSku.toUpperCase();
				} else if (mode === "custom") generatedSku = prefix;
				if (useSuffix) {
					const random = Math.floor(Math.random() * 1e4).toString().padStart(4, "0");
					generatedSku += `-${random}`;
				}
				const skuInput = document.getElementById("sku-input");
				if (skuInput) {
					skuInput._ssAutoSku = true;
					skuInput.value = generatedSku;
					skuInput._ssAutoSku = false;
					chrome.storage.local.set({ ebaySku: generatedSku });
					console.log("✅ Generated SKU:", generatedSku);
					if (typeof window.SSListingDraft !== "undefined") window.SSListingDraft.patchDraft({
						sku: generatedSku,
						sku_source: "generated"
					}).catch(() => {});
				}
			});
		} catch (error) {
			console.error("❌ Error loading SKU settings:", error);
		}
	}
	function getASIN() {
		const match = window.location.href.match(/\/dp\/([A-Z0-9]{10})/);
		return match ? match[1] : null;
	}
	async function generateSKU() {
		try {
			console.log("🏷️ Generating SKU...");
			const result = await chrome.storage.sync.get(["selectedSKU", "autoSkuEnabled"]);
			const prefix = result.selectedSKU || "AB";
			const autoSkuEnabled = result.autoSkuEnabled !== void 0 ? result.autoSkuEnabled : true;
			console.log("📊 Using prefix:", prefix, "Auto enabled:", autoSkuEnabled);
			const generatedSku = `${prefix}${Date.now().toString().slice(-6)}`;
			console.log("✅ Generated SKU:", generatedSku);
			const skuInput = document.getElementById("sku-input");
			if (skuInput) {
				skuInput.value = generatedSku;
				skuInput.readOnly = autoSkuEnabled;
			}
			const skuPrefixSelect = document.getElementById("sku-prefix");
			if (skuPrefixSelect) skuPrefixSelect.value = prefix;
			await chrome.storage.local.set({ ebaySku: generatedSku });
			console.log("🔒 SKU saved to storage:", generatedSku);
		} catch (error) {
			console.error("❌ Error generating SKU:", error);
		}
	}
	window.forceLoadExtension = function() {
		console.log("🔧 Manually triggering extension load...");
		const existingContainer = document.getElementById("initial-list-button-container");
		if (existingContainer) existingContainer.remove();
		const existingButton = document.getElementById("initial-list-button");
		if (existingButton) existingButton.remove();
		console.log("✅ List to eBay button created!");
	};
	window.debugAmazonPage = function() {
		console.log("🔍 Debugging Amazon page elements...");
		console.log("🌐 URL:", window.location.href);
		console.log("🏷️ Title:", document.title);
		console.log("🛒 Domain:", window.location.hostname);
		const elements = {
			productTitle: document.getElementById("productTitle"),
			dpContainer: document.querySelector("#dp-container"),
			dataAsin: document.querySelector("[data-asin]"),
			priceWhole: document.querySelector(".a-price-whole"),
			priceDeal: document.querySelector("#priceblock_dealprice"),
			priceOur: document.querySelector("#priceblock_ourprice"),
			buyBox: document.querySelector("#buybox"),
			addToCart: document.querySelector("#add-to-cart-button"),
			productDetails: document.querySelector("#productDetails")
		};
		Object.entries(elements).forEach(([name, element]) => {
			console.log(`${name}:`, !!element, element ? element.textContent?.substring(0, 50) : "");
		});
		return elements;
	};
	var waitForProductPageReady = (checkReady, callback) => {
		if (checkReady()) {
			callback();
			return;
		}
		const observer = new MutationObserver((mutations, obs) => {
			if (checkReady()) {
				obs.disconnect();
				callback();
			}
		});
		observer.observe(document.documentElement, {
			childList: true,
			subtree: true
		});
		setTimeout(() => {
			observer.disconnect();
			callback();
		}, 1e4);
	};
	var initializeApp = async () => {
		if (window.location.hash.includes("sellersuit_auto_list") || window.location.search.includes("sellersuit_auto_list")) {
			console.log("[Amazon Injector] Auto-list trigger detected, waiting for scannable DOM...");
			const checkReady = () => {
				return !!document.getElementById("productTitle") || !!document.getElementById("dp-container") || !!document.querySelector("#buybox, #desktop_buybox");
			};
			waitForProductPageReady(checkReady, () => {
				console.log("[Amazon Injector] DOM scannable, opening side panel & triggering auto-scan...");
				chrome.runtime.sendMessage({ action: "OPEN_SIDE_PANEL" });
				chrome.runtime.sendMessage({ action: "DOM_READY_AUTO_SCAN" });
			});
			const newSearch = window.location.search.replace(/[?&]sellersuit_auto_list=true/, "").replace(/^&/, "?");
			const newHash = window.location.hash.replace(/#?sellersuit_auto_list=true/, "");
			history.replaceState(null, null, window.location.pathname + newSearch + newHash);
		}
		console.log("✅ eBay Lister extension initialized.");
	};
	async function _applyPricingToProduct(product) {
		if (!window.SSPricingApply) {
			console.warn("[SS Pricing] SSPricingApply unavailable — product left unpriced.");
			return {
				priced: false,
				reason: "pricing_apply_unavailable",
				ruleVersion: null
			};
		}
		return window.SSPricingApply.applyToProduct(product, "amazon");
	}
	chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
		if (request.action === "SCRAPE_PRODUCT_DATA") {
			console.log("[Amazon Injector] Received SCRAPE_PRODUCT_DATA request");
			try {
				const productData = {
					title: document.querySelector("#productTitle")?.textContent?.trim() || "",
					productTitle: document.querySelector("#productTitle")?.textContent?.trim() || "",
					description: document.querySelector("#productDescription")?.textContent?.trim() || "",
					productDescription: document.querySelector("#productDescription")?.textContent?.trim() || "",
					category: document.querySelector("#wayfinding-breadcrumbs_feature_div")?.textContent?.trim() || "",
					brand: document.querySelector("#bylineInfo")?.textContent?.replace(/^(Brand:|Visit the|Store)/, "").trim() || "",
					price: document.querySelector(".a-price .a-offscreen")?.textContent?.trim() || "",
					asin: window.location.pathname.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || "",
					ASIN: window.location.pathname.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || ""
				};
				if (typeof ExtensionConfig !== "undefined" && ExtensionConfig.FEATURES.DEBUG_MODE) console.log("[Amazon Injector] Scraped product data (hidden in prod)", productData);
				sendResponse({
					success: true,
					data: productData
				});
			} catch (error) {
				console.error("[Amazon Injector] Error scraping product data:", error);
				sendResponse({
					success: false,
					error: error.message
				});
			}
			return true;
		}
		if (request.action === "SCRAPE_COMPLETE_PRODUCT") {
			console.log("[Amazon Injector] Received SCRAPE_COMPLETE_PRODUCT request");
			try {
				const productData = scrapeCompleteProductData();
				chrome.storage.local.set({
					completeProductData: productData,
					lastScraped: Date.now()
				}, () => {
					console.log("[Amazon Injector] Product data stored in chrome.storage");
				});
				sendResponse({
					success: true,
					data: productData,
					fieldsCount: Object.keys(productData).length,
					specsCount: Object.keys(productData.specifications || {}).length
				});
			} catch (error) {
				console.error("[Amazon Injector] Error scraping complete product data:", error);
				sendResponse({
					success: false,
					error: error.message
				});
			}
			return true;
		}
		if (request.action === "PEEK_PRODUCT") {
			try {
				const title = document.getElementById("productTitle")?.innerText?.trim() || "";
				const mainImg = (document.getElementById("landingImage") || document.getElementById("imgBlkFront"))?.getAttribute("data-old-hires") || document.getElementById("landingImage")?.src || "";
				let variantCount = 0;
				try {
					const jqData = window.P && window.P.getNow && window.P.getNow({ "features": ["twister"] })?.data?.colorImages;
					if (jqData) {
						const allAsins = /* @__PURE__ */ new Set();
						Object.values(jqData).forEach((arr) => Array.isArray(arr) && arr.forEach((e) => e.asin && allAsins.add(e.asin)));
						variantCount = allAsins.size;
					}
				} catch (_) {}
				if (variantCount === 0) variantCount = document.querySelectorAll("#variation_color_name li, #variation_size_name li, .swatchAvailable, .swatchSelect").length;
				let selectedLabel = "";
				const selColor = document.querySelector("#variation_color_name .selection, #variation_color_name .a-color-base")?.textContent?.trim();
				const selSize = document.querySelector("#variation_size_name .selection, #variation_size_name .a-color-base")?.textContent?.trim();
				if (selColor) selectedLabel = selColor;
				else if (selSize) selectedLabel = selSize;
				const currentAsin = document.getElementById("ASIN")?.value?.trim() || "";
				sendResponse({
					success: true,
					data: {
						title,
						mainImg,
						variantCount,
						selectedLabel,
						currentAsin
					}
				});
			} catch (err) {
				sendResponse({
					success: false,
					error: err.message
				});
			}
			return false;
		}
		if (request.action === "SCRAPE_SINGLE") {
			(async () => {
				try {
					const _adapter = window.SSSupplierRegistry?.match(location.href);
					if (!_adapter) {
						sendResponse({
							success: false,
							error: "No supplier adapter for this page"
						});
						return;
					}
					const product = _adapter.normalize(await _adapter.scrapeProduct());
					console.log("[SS SCRAPE_SINGLE] final images count:", product.images ? product.images.length : 0);
					console.log("[SS SCRAPE_SINGLE] variants[0].img:", product.variants?.[0]?.img || null);
					const rawPrice = parseFloat(product.price) || 0;
					const _pricingOutcome = await _applyPricingToProduct(product);
					console.log("[SS SCRAPE_SINGLE] raw price:", rawPrice, "| finalPrice:", product.finalPrice, "| ruleVersion:", _pricingOutcome.ruleVersion);
					if (!product.finalPrice || product.finalPrice <= 0) console.warn(`[SS SCRAPE_SINGLE] finalPrice missing (${_pricingOutcome.reason}) — configure Supplier Pricing in the dashboard`);
					if (typeof window.SSListingDraft !== "undefined") {
						const draft = window.SSListingDraft.productToDraft(product, "single");
						await window.SSListingDraft.saveDraft(draft);
					} else await chrome.storage.local.set({ currentProduct: product });
					sendResponse({
						success: true,
						data: product
					});
				} catch (err) {
					sendResponse({
						success: false,
						error: err.message
					});
				}
			})();
			return true;
		}
		if (request.action === "SCRAPE_VARIANTS") {
			(async () => {
				try {
					const _adapter = window.SSSupplierRegistry?.match(location.href);
					if (!_adapter) {
						sendResponse({
							success: false,
							error: "No supplier adapter for this page"
						});
						return;
					}
					const product = _adapter.normalize(await _adapter.scrapeVariants(request.options || {}));
					console.log("[SS SCRAPE_VARIANTS] variants count:", product.variants ? product.variants.length : 0);
					console.log("[SS SCRAPE_VARIANTS] images count:", product.images ? product.images.length : 0);
					const rawPrice = parseFloat(product.price) || 0;
					const _pricingOutcome2 = await _applyPricingToProduct(product);
					console.log("[SS SCRAPE_VARIANTS] raw price:", rawPrice, "| finalPrice:", product.finalPrice, "| ruleVersion:", _pricingOutcome2.ruleVersion);
					if (!product.finalPrice || product.finalPrice <= 0) console.warn(`[SS SCRAPE_VARIANTS] finalPrice missing (${_pricingOutcome2.reason}) — configure Supplier Pricing in the dashboard`);
					if (typeof window.SSListingDraft !== "undefined") {
						const draft = window.SSListingDraft.productToDraft(product, "all");
						await window.SSListingDraft.saveDraft(draft);
					} else await chrome.storage.local.set({ currentProduct: product });
					sendResponse({
						success: true,
						data: product
					});
				} catch (err) {
					sendResponse({
						success: false,
						error: err.message
					});
				}
			})();
			return true;
		}
		if (request.action === "GENERATE_AI_TITLES") {
			console.log("[Amazon Injector] Received GENERATE_AI_TITLES request");
			const generateBtn = document.getElementById("generate-ai-titles-btn");
			if (generateBtn) {
				generateBtn.click();
				console.log("[Amazon Injector] Clicked Generate AI Titles button");
				sendResponse({ success: true });
			} else {
				console.error("[Amazon Injector] Generate AI Titles button not found");
				sendResponse({
					success: false,
					error: "Please click the \"List it\" button first to open the extension panel on the page."
				});
			}
			return true;
		}
		if (request.action === "EXTEND_PANEL") {
			(async () => {
				try {
					if (!document.getElementById("snipe-root-wrapper")) {
						const d = await chrome.storage.local.get("currentProduct");
						await injectUI({
							fromSidebar: true,
							sidebarImages: Array.isArray(d.currentProduct?.images) ? d.currentProduct.images : []
						});
					}
					await showSidebarExtended();
					chrome.runtime.sendMessage({ action: "CLOSE_SIDE_PANEL" });
					sendResponse({ success: true });
				} catch (e) {
					console.error("[EXTEND_PANEL] error:", e);
					sendResponse({
						success: false,
						error: e.message
					});
				}
			})();
			return true;
		}
		if (request.action === "PREPARE_EBAY_LISTING") {
			(async () => {
				try {
					let fullData;
					if (request.options?.skipScrape) fullData = (await chrome.storage.local.get("currentProduct")).currentProduct;
					if (!fullData) {
						const _adapter = window.SSSupplierRegistry?.match(location.href);
						if (_adapter) try {
							const _raw = await _adapter.scrapeVariants(request.options || {
								minQty: 0,
								allowLowQty: true
							});
							fullData = _adapter.normalize(_raw);
						} catch (scraperErr) {
							console.warn("[PREPARE_EBAY_LISTING] adapter.scrapeVariants failed, using DOM fallback:", scraperErr.message);
							fullData = scrapeFullProductData();
						}
						else fullData = scrapeFullProductData();
						await chrome.storage.local.set({ currentProduct: fullData });
					}
					const productDetails = scrapeProductDetails();
					await storeWatermarkedImages();
					const extProduct = (await new Promise((r) => chrome.storage.local.get("currentProduct", r))).currentProduct || {};
					if (extProduct.price_source === "manual" && parseFloat(extProduct.finalPrice) > 0) {
						fullData.price_source = "manual";
						fullData.finalPrice = extProduct.finalPrice;
					}
					if (Array.isArray(fullData.variants) && Array.isArray(extProduct.variants)) fullData.variants.forEach((fv) => {
						const match = extProduct.variants.find((ev) => {
							if (fv.supplierVariantId && fv.supplierVariantId === ev.supplierVariantId) return true;
							if (fv.asin && fv.asin === ev.asin) return true;
							if (fv.attrs && ev.attrs && Object.keys(fv.attrs).length === Object.keys(ev.attrs).length) return Object.entries(fv.attrs).every(([k, v]) => {
								const vName = v && typeof v === "object" ? v.productName : v;
								const evVal = ev.attrs[k];
								return vName === (evVal && typeof evVal === "object" ? evVal.productName : evVal);
							});
							return false;
						});
						if (match && parseFloat(match.ebayPrice) > 0) {
							fv.ebayPrice = match.ebayPrice;
							fv.finalPrice = match.finalPrice || match.ebayPrice;
							if (match.price_source) fv.price_source = match.price_source;
						}
					});
					await _applyPricingToProduct(fullData);
					if (window.SSVariationNormalizer) {
						fullData = window.SSVariationNormalizer.normalizeProduct(fullData, {
							dedupe: true,
							dropInvalid: true
						});
						await chrome.storage.local.set({ currentProduct: fullData });
					}
					sendResponse({
						success: true,
						fullData,
						productDetails
					});
				} catch (err) {
					console.error("[PREPARE_EBAY_LISTING] error:", err);
					sendResponse({
						success: false,
						error: err.message
					});
				}
			})();
			return true;
		}
	});
	function startExtension() {
		console.log("[Amazon Injector] Starting extension initialization...");
		initializeApp();
		setTimeout(() => {
			if (!document.getElementById("initial-list-button") && !document.getElementById("snipe-root-wrapper")) {
				console.log("[Amazon Injector] Button not found, retrying...");
				initializeApp();
			}
		}, 1e3);
	}
	if (document.readyState === "complete") startExtension();
	else if (document.readyState === "interactive") startExtension();
	else document.addEventListener("DOMContentLoaded", startExtension);
	window.addEventListener("load", () => {
		if (!document.getElementById("initial-list-button") && !document.getElementById("snipe-root-wrapper")) {
			console.log("[Amazon Injector] Load event - attempting initialization");
			startExtension();
		}
	});
	var lastUrl = location.href;
	var urlObserver = new MutationObserver(() => {
		if (location.href !== lastUrl) {
			lastUrl = location.href;
			console.log("[Amazon Injector] URL changed, re-initializing...");
			setTimeout(startExtension, 500);
		}
	});
	if (document.body) urlObserver.observe(document.body, {
		childList: true,
		subtree: true
	});
	else document.addEventListener("DOMContentLoaded", () => {
		urlObserver.observe(document.body, {
			childList: true,
			subtree: true
		});
	});
	//#endregion
	//#region content_scripts/image_editor.js
	(() => {
		const EDITOR_FRAME_ID = "snipe-editor-iframe";
		let activeEditorFrame = null;
		let activeImageIndex = -1;
		let activeImageSrc = null;
		window.openImageEditor = function(src, index) {
			if (activeEditorFrame) {
				console.warn("Editor already open");
				return;
			}
			console.log("🚀 Opening Image Editor (Iframe Mode)...", {
				src,
				index
			});
			activeImageIndex = index;
			activeImageSrc = src;
			const frame = document.createElement("iframe");
			frame.id = EDITOR_FRAME_ID;
			frame.src = chrome.runtime.getURL("ui/editor_frame.html");
			Object.assign(frame.style, {
				position: "fixed",
				top: "0",
				left: "0",
				width: "100vw",
				height: "100vh",
				border: "none",
				zIndex: "2147483647",
				backgroundColor: "transparent",
				display: "block"
			});
			document.body.appendChild(frame);
			activeEditorFrame = frame;
			document.body.style.overflow = "hidden";
			window.addEventListener("message", handleEditorMessage);
		};
		function handleEditorMessage(event) {
			const { type, payload } = event.data;
			if (!type) return;
			console.log("[Host Bridge] Received:", type);
			switch (type) {
				case "EDITOR_READY":
					if (activeEditorFrame && activeEditorFrame.contentWindow) activeEditorFrame.contentWindow.postMessage({
						type: "INIT_IMAGE",
						payload: {
							src: activeImageSrc,
							index: activeImageIndex
						}
					}, "*");
					break;
				case "SAVE_IMAGE":
					handleSaveImage(payload.dataUrl);
					break;
				case "CLOSE_EDITOR":
					closeEditorFrame();
					break;
			}
		}
		async function handleSaveImage(dataUrl) {
			if (activeImageIndex === -1) return;
			console.log("💾 Saving image to page DOM...");
			const container = document.querySelector(`.product-image-container[data-image-index="${activeImageIndex}"]`);
			if (container) {
				const img = container.querySelector("img.product-image-1600") || container.querySelector("img");
				if (img) {
					img.src = dataUrl;
					console.log("✅ Page Image Updated");
				}
			}
			try {
				const STORAGE_KEY = "watermarkedImages";
				const result = await chrome.storage.session.get(STORAGE_KEY);
				const arr = Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
				if (arr.length <= activeImageIndex) for (let i = arr.length; i <= activeImageIndex; i++) arr[i] = null;
				arr[activeImageIndex] = dataUrl;
				const totalCharCount = arr.reduce((sum, item) => sum + (item ? item.length : 0), 0);
				console.log(`📊 image_editor: Estimated storage payload size: ${(totalCharCount / 1024 / 1024).toFixed(2)} MB`);
				if (totalCharCount > 9.5 * 1024 * 1024) {
					console.error(`❌ image_editor: Payload size of ${(totalCharCount / 1024 / 1024).toFixed(2)} MB exceeds session storage quota.`);
					alert(`⚠️ Error: Storing this edited image would exceed the session storage quota (~10MB limit). Please use a smaller image or reduce quality.`);
					return;
				}
				await new Promise((resolve, reject) => {
					chrome.storage.session.set({ [STORAGE_KEY]: arr }, () => {
						if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
						else resolve();
					});
				});
				console.log("✅ Saved to Session Storage");
			} catch (e) {
				console.error("Failed to save to session storage", e);
				alert(`⚠️ Error saving edited image to session storage: ${e.message || e}`);
			}
			try {
				const p = (await chrome.storage.local.get("currentProduct")).currentProduct;
				if (p && Array.isArray(p.images) && activeImageIndex >= 0 && activeImageIndex < p.images.length) {
					const originalUrl = p.images[activeImageIndex];
					p.images[activeImageIndex] = dataUrl;
					if (Array.isArray(p.variants)) {
						let propagatedCount = 0;
						p.variants.forEach((v) => {
							if (v.img === originalUrl || v.image === originalUrl) {
								v.img = dataUrl;
								v.image = dataUrl;
								propagatedCount++;
							}
						});
						if (propagatedCount > 0) console.log(`✅ Propagated edited image to ${propagatedCount} matching variants`);
					}
					await chrome.storage.local.set({ currentProduct: p });
					console.log("✅ Edited image persisted to currentProduct.images[" + activeImageIndex + "]");
				}
			} catch (e) {
				console.error("Failed to persist edited image to currentProduct", e);
			}
			closeEditorFrame();
		}
		function closeEditorFrame() {
			if (!activeEditorFrame) return;
			console.log("🚪 Closing Editor Frame");
			window.removeEventListener("message", handleEditorMessage);
			activeEditorFrame.remove();
			activeEditorFrame = null;
			activeImageIndex = -1;
			activeImageSrc = null;
			document.body.style.overflow = "";
		}
		window.__SNIPE_OPEN_IMAGE_EDITOR__ = window.openImageEditor;
	})();
	//#endregion
	//#region content_scripts/amazon_fulfiller.js
	(async () => {
		console.info("Amazon auto-ordering is disabled in this build.");
	})();
	//#endregion
	//#region common/listing-card-core.js
	(function(root) {
		"use strict";
		const MAX_SOURCE_TEXT_LENGTH = 1e3;
		const SEARCH_TARGETS = Object.freeze([
			"ebay",
			"amazon",
			"walmart",
			"aliexpress",
			"temu",
			"alibaba"
		]);
		const MARKETPLACE_HOSTS = Object.freeze({
			amazon: /^(?:[^.]+\.)?amazon\.(?:com|co\.uk|de|ca|com\.au)$/i,
			walmart: /^(?:[^.]+\.)?walmart\.(?:com|ca)$/i,
			ebay: /^(?:[^.]+\.)?ebay\.(?:com|co\.uk|de|fr|com\.au|it|es)$/i,
			aliexpress: /^(?:[^.]+\.)?aliexpress\.(?:com|ru|us)$/i
		});
		const SEARCH_HOSTS = Object.freeze({
			ebay: "www.ebay.com",
			amazon: "www.amazon.com",
			walmart: "www.walmart.com",
			aliexpress: "www.aliexpress.com",
			temu: "www.temu.com",
			alibaba: "www.alibaba.com"
		});
		function normalizeText(value) {
			return String(value || "").slice(0, MAX_SOURCE_TEXT_LENGTH).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
		}
		function cleanSearchQuery(rawTitle) {
			const normalized = normalizeText(rawTitle);
			if (!normalized) return "";
			let cleaned = normalized.replace(/^new\s+listing\b\s*[:\-\u2013\u2014|\u2022]*/i, "").replace(/\s+(?:for\s+sale(?:\s+online)?|buy\s+it\s+now)\s*[|\u2013\u2014]\s*eBay(?:\.[a-z.]+)?\s*$/i, "").replace(/\s*[|\u2013\u2014]\s*eBay(?:\.[a-z.]+)?\s*$/i, "");
			for (let pass = 0; pass < 3; pass += 1) {
				const next = cleaned.replace(/\s+(?:[|\u2022\u00b7\u2013\u2014-])\s*(?:(?:free|fast|same[- ]day|expedited)\s+shipping|ships?\s+(?:free|fast|today)|free\s+returns?)\b.*$/i, "");
				if (next === cleaned) break;
				cleaned = next;
			}
			cleaned = cleaned.replace(/\s+(?:with\s+)?(?:free|fast)\s+shipping\s*$/i, "").replace(/[\u2605\u2606\u2665\u2764\u2713\u2714\u2705\ud83d\udd25]+/gu, " ").replace(/([!#*_~|])\1+/g, " ");
			cleaned = normalizeText(cleaned);
			return cleaned || normalized;
		}
		function encodeTitle(title) {
			return encodeURIComponent(normalizeText(title).replace(/"/g, "")).replace(/%2F/g, " ");
		}
		function buildSearchUrl(target, title) {
			if (!SEARCH_TARGETS.includes(target)) return null;
			const encoded = encodeTitle(title);
			if (!encoded) return null;
			switch (target) {
				case "ebay": return `https://www.ebay.com/sch/i.html?_nkw=${encoded}&_sop=12`;
				case "amazon": return `https://www.amazon.com/s?k=${encoded}`;
				case "walmart": return `https://www.walmart.com/search/?query=${encoded}`;
				case "aliexpress": return `https://www.aliexpress.com/w/wholesale-${encoded}.html`;
				case "temu": return `https://www.temu.com/search_result.html?search_key=${encoded}`;
				case "alibaba": return `https://www.alibaba.com/trade/search?SearchText=${encoded}`;
				default: return null;
			}
		}
		function isAllowedSearchUrl(value) {
			try {
				const url = new URL(value);
				if (url.protocol !== "https:") return false;
				return Object.values(SEARCH_HOSTS).includes(url.hostname.toLowerCase());
			} catch (_) {
				return false;
			}
		}
		function getMarketplace(hostname) {
			const host = normalizeText(hostname).toLowerCase().replace(/:\d+$/, "");
			for (const [marketplace, pattern] of Object.entries(MARKETPLACE_HOSTS)) if (pattern.test(host)) return marketplace;
			return null;
		}
		function toUrl(value) {
			try {
				return new URL(value, "https://www.ebay.com");
			} catch (_) {
				return null;
			}
		}
		function extractEbayItemId(value) {
			const url = toUrl(value);
			if (!url || getMarketplace(url.hostname) !== "ebay") return "";
			const match = /^\/itm\/(?:[^/?#]+\/)?(\d{9,15})(?:[/?#]|$)/i.exec(url.pathname);
			return match ? match[1] : "";
		}
		function isEbayItemUrl(value) {
			return Boolean(extractEbayItemId(value));
		}
		function safeQuery(doc, selector) {
			try {
				return doc?.querySelector?.(selector) || null;
			} catch (_) {
				return null;
			}
		}
		function safeQueryAll(doc, selector) {
			try {
				return Array.from(doc?.querySelectorAll?.(selector) || []);
			} catch (_) {
				return [];
			}
		}
		function nodeText(node) {
			return normalizeText(node?.textContent || node?.innerText || "");
		}
		function firstText(doc, selectors, attributes = []) {
			for (const selector of selectors) {
				const node = safeQuery(doc, selector);
				if (!node) continue;
				for (const attribute of attributes) {
					const value = normalizeText(node.getAttribute?.(attribute));
					if (value) return value;
				}
				const text = nodeText(node);
				if (text) return text;
			}
			return "";
		}
		function firstAttribute(doc, selectors, attribute) {
			for (const selector of selectors) {
				const value = normalizeText(safeQuery(doc, selector)?.getAttribute?.(attribute));
				if (value) return value;
			}
			return "";
		}
		function safeHttpUrl(value) {
			try {
				const url = new URL(normalizeText(value));
				return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
			} catch (_) {
				return "";
			}
		}
		function collectStructuredData(doc) {
			const nodes = [];
			const queue = [];
			for (const script of safeQueryAll(doc, "script[type=\"application/ld+json\"]")) try {
				queue.push(JSON.parse(script.textContent || ""));
			} catch (_) {}
			while (queue.length && nodes.length < 100) {
				const value = queue.shift();
				if (Array.isArray(value)) {
					queue.push(...value);
					continue;
				}
				if (!value || typeof value !== "object") continue;
				nodes.push(value);
				if (Array.isArray(value["@graph"])) queue.push(...value["@graph"]);
			}
			return nodes;
		}
		function hasType(node, expectedType) {
			return (Array.isArray(node?.["@type"]) ? node["@type"] : [node?.["@type"]]).some((type) => normalizeText(type).toLowerCase() === expectedType.toLowerCase());
		}
		function getProductStructuredData(doc) {
			return collectStructuredData(doc).find((node) => hasType(node, "Product")) || null;
		}
		function firstOffer(product) {
			if (!product?.offers) return null;
			return Array.isArray(product.offers) ? product.offers[0] || null : product.offers;
		}
		function structuredName(value) {
			if (typeof value === "string") return normalizeText(value);
			return normalizeText(value?.name);
		}
		function structuredImage(value) {
			if (Array.isArray(value)) return safeHttpUrl(value[0]);
			if (typeof value === "object") return safeHttpUrl(value?.url || value?.contentUrl);
			return safeHttpUrl(value);
		}
		function conditionLabel(value) {
			const text = normalizeText(value);
			if (!text) return "";
			return normalizeText((text.split("/").filter(Boolean).pop() || text).replace(/Condition$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2"));
		}
		function readLabeledValue(doc, targetLabel) {
			const target = normalizeText(targetLabel).replace(/:$/, "").toLowerCase();
			const rows = [
				...safeQueryAll(doc, ".ux-layout-section-evo__row dl"),
				...safeQueryAll(doc, "dl.ux-labels-values"),
				...safeQueryAll(doc, ".ux-labels-values")
			];
			const seen = /* @__PURE__ */ new Set();
			for (const row of rows) {
				if (seen.has(row)) continue;
				seen.add(row);
				const labelNode = safeQuery(row, ".ux-labels-values__labels-content") || safeQuery(row, ".ux-labels-values__labels") || safeQuery(row, "dt");
				const valueNode = safeQuery(row, ".ux-labels-values__values-content") || safeQuery(row, ".ux-labels-values__values") || safeQuery(row, "dd");
				if (nodeText(labelNode).replace(/:$/, "").toLowerCase() === target) return nodeText(valueNode);
			}
			return "";
		}
		function extractEbayProduct(doc, href) {
			const product = getProductStructuredData(doc);
			const offer = firstOffer(product);
			const domTitle = firstText(doc, [
				"h1.x-item-title__mainTitle span.ux-textspans",
				"h1.x-item-title__mainTitle",
				".x-item-title__mainTitle",
				"[data-testid=\"x-item-title\"] h1",
				"h1[itemprop=\"name\"]",
				"h1#itemTitle"
			]);
			const metaTitle = firstAttribute(doc, ["meta[property=\"og:title\"]"], "content");
			const documentTitle = normalizeText(doc?.title);
			const title = domTitle || normalizeText(product?.name) || metaTitle || documentTitle;
			const domPrice = firstText(doc, [
				".x-price-primary span.ux-textspans",
				".x-price-primary",
				"[data-testid=\"x-price-primary\"]",
				"[itemprop=\"price\"]"
			], ["content"]);
			const structuredPrice = normalizeText(offer?.price || offer?.lowPrice || product?.offers?.lowPrice);
			const currency = normalizeText(offer?.priceCurrency || product?.offers?.priceCurrency) || firstAttribute(doc, ["meta[property=\"product:price:currency\"]"], "content");
			const price = domPrice || [currency, structuredPrice].filter(Boolean).join(" ");
			const domImage = firstAttribute(doc, [
				".ux-image-carousel-item.active img",
				".ux-image-carousel img[src]",
				"[data-testid=\"ux-image-carousel\"] img[src]",
				"img#icImg"
			], "src");
			const metaImage = firstAttribute(doc, ["meta[property=\"og:image\"]"], "content");
			const image = safeHttpUrl(domImage) || safeHttpUrl(metaImage) || structuredImage(product?.image);
			const condition = firstText(doc, [
				".x-item-condition-text .ux-textspans",
				".x-item-condition-text",
				"[data-testid=\"x-item-condition-text\"]"
			]) || readLabeledValue(doc, "Condition") || conditionLabel(offer?.itemCondition || product?.itemCondition);
			const seller = firstText(doc, [
				".x-sellercard-atf__info__about-seller a span",
				".x-sellercard-atf__info__about-seller a",
				".ux-seller-section__item--seller a",
				"[data-testid=\"x-sellercard-atf\"] a[href*=\"/str/\"]"
			]) || structuredName(offer?.seller);
			const brand = readLabeledValue(doc, "Brand") || structuredName(product?.brand);
			return {
				supplier: "ebay",
				productId: extractEbayItemId(href),
				idLabel: "Item ID",
				title,
				searchQuery: cleanSearchQuery(title),
				price,
				currency,
				image,
				condition,
				seller,
				brand,
				url: normalizeText(href)
			};
		}
		function productFingerprint(data) {
			return [
				data?.productId,
				data?.searchQuery || data?.title,
				data?.price,
				data?.condition,
				data?.seller,
				data?.brand,
				data?.image
			].map(normalizeText).join("");
		}
		root.SSListingCardCore = Object.freeze({
			SEARCH_TARGETS,
			buildSearchUrl,
			cleanSearchQuery,
			encodeTitle,
			extractEbayItemId,
			extractEbayProduct,
			getMarketplace,
			isAllowedSearchUrl,
			isEbayItemUrl,
			normalizeText,
			productFingerprint
		});
	})(window);
	//#endregion
	//#region content_scripts/listing_card_injector.js
	(function() {
		"use strict";
		if (window.__SB1_LISTING_CARD_INIT__) return;
		window.__SB1_LISTING_CARD_INIT__ = true;
		const CardCore = window.SSListingCardCore;
		if (!CardCore) {
			console.error("[SellerSuit] Listing card core is unavailable; skipping card injection.");
			return;
		}
		const SVG = {
			ebay: `<svg width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg" viewBox="0.359 21.68880147788684 251.28199999999998 282.31119852211316" class="sb1c-svg-icon sb1c-svg-ebay"><path d="M152.338 157.13a70.327 70.327 0 1 0-53.8 1.662l6.788-17.937a51.149 51.149 0 1 1 39.128-1.209z" fill="#414141"/><path d="M.359 98.405h57.11V304h-39.11c-9.941 0-18-8.059-18-18z" fill="#ea323c"/><path d="M251.641 98.405h-57.109V304h39.109c9.941 0 18-8.059 18-18z" fill="#88b621"/><path d="M194.531 98.405H126V304h68.531z" fill="#f5ae03"/><path d="M126 98.405H57.468V304H126z" fill="#0064d1"/></svg>`,
			walmart: `<svg width="24" height="24" xmlns="http://www.w3.org/2000/svg" xml:space="preserve" id="walmart" x="0" y="0" style="enable-background:new 0 0 532.262 600" version="1.1" viewBox="0 0 532.262 600" class="sb1c-svg-icon sb1c-svg-walmart"><g><path d="M375.663 273.363c12.505-2.575 123.146-53.269 133.021-58.97 22.547-13.017 30.271-41.847 17.254-64.393s-41.847-30.271-64.393-17.254c-9.876 5.702-109.099 76.172-117.581 85.715-9.721 10.937-11.402 26.579-4.211 39.033C346.945 269.949 361.331 276.314 375.663 273.363zM508.685 385.607c-9.876-5.702-120.516-56.396-133.021-58.97-14.332-2.951-28.719 3.415-35.909 15.87-7.191 12.455-5.51 28.097 4.211 39.033 8.482 9.542 107.705 80.013 117.581 85.715 22.546 13.017 51.376 5.292 64.393-17.254S531.231 398.624 508.685 385.607zM266.131 385.012c-14.382 0-27.088 9.276-31.698 23.164-4.023 12.117-15.441 133.282-15.441 144.685 0 26.034 21.105 47.139 47.139 47.139 26.034 0 47.139-21.105 47.139-47.139 0-11.403-11.418-132.568-15.441-144.685C293.219 394.288 280.513 385.012 266.131 385.012zM156.599 326.637c-12.505 2.575-123.146 53.269-133.021 58.97C1.031 398.624-6.694 427.454 6.323 450c13.017 22.546 41.847 30.271 64.393 17.254 9.876-5.702 109.098-76.172 117.58-85.715 9.722-10.937 11.402-26.579 4.211-39.033S170.931 323.686 156.599 326.637zM70.717 132.746C48.171 119.729 19.341 127.454 6.323 150c-13.017 22.546-5.292 51.376 17.254 64.393 9.876 5.702 120.517 56.396 133.021 58.97 14.332 2.951 28.719-3.415 35.91-15.87 7.191-12.455 5.51-28.096-4.211-39.033C179.815 208.918 80.592 138.447 70.717 132.746zM266.131 0c-26.035 0-47.139 21.105-47.139 47.139 0 11.403 11.418 132.568 15.441 144.685 4.611 13.888 17.317 23.164 31.698 23.164s27.088-9.276 31.698-23.164c4.023-12.117 15.441-133.282 15.441-144.685C313.27 21.105 292.165 0 266.131 0z" style="fill:#ffc220"/></g></svg>`,
			amazon: `<svg width="24" height="24" viewBox="0 0 122.879 111.709" class="sb1c-svg-icon sb1c-svg-amazon" xml:space="preserve"><g><path fill="#000" d="M33.848,54.85c0-5.139,1.266-9.533,3.798-13.182c2.532-3.649,5.995-6.404,10.389-8.266 c4.021-1.713,8.974-2.941,14.858-3.687c2.01-0.223,5.287-0.521,9.83-0.894v-1.899c0-4.766-0.521-7.968-1.564-9.607 c-1.564-2.235-4.021-3.351-7.373-3.351h-0.893c-2.458,0.223-4.581,1.005-6.368,2.345c-1.787,1.341-2.942,3.202-3.463,5.586 c-0.298,1.489-1.042,2.345-2.234,2.569l-12.847-1.564c-1.266-0.298-1.899-0.968-1.899-2.011c0-0.223,0.037-0.484,0.111-0.781 c1.266-6.628,4.375-11.543,9.328-14.746C50.473,2.161,56.264,0.373,62.893,0h2.793c8.488,0,15.117,2.197,19.885,6.591 c0.746,0.748,1.438,1.55,2.066,2.401c0.631,0.856,1.135,1.62,1.506,2.29c0.373,0.67,0.709,1.639,1.006,2.904 c0.299,1.267,0.521,2.142,0.672,2.625c0.148,0.484,0.26,1.527,0.334,3.129c0.074,1.601,0.111,2.55,0.111,2.848v27.034 c0,1.936,0.279,3.705,0.838,5.306c0.559,1.602,1.1,2.756,1.619,3.463c0.521,0.707,1.379,1.844,2.57,3.406 c0.447,0.672,0.67,1.268,0.67,1.789c0,0.596-0.297,1.115-0.895,1.563c-6.18,5.363-9.531,8.268-10.053,8.715 c-0.893,0.67-1.973,0.744-3.24,0.223c-1.041-0.895-1.953-1.75-2.736-2.57c-0.781-0.818-1.34-1.414-1.676-1.787 c-0.334-0.371-0.875-1.098-1.619-2.178s-1.268-1.807-1.564-2.178c-4.17,4.543-8.266,7.373-12.287,8.49 c-2.533,0.744-5.661,1.117-9.384,1.117c-5.735,0-10.445-1.77-14.131-5.307C35.691,66.336,33.848,61.328,33.848,54.85L33.848,54.85z M53.062,52.615c0,2.905,0.727,5.232,2.178,6.982c1.453,1.75,3.407,2.625,5.865,2.625c0.224,0,0.54-0.037,0.95-0.111 c0.408-0.076,0.688-0.113,0.838-0.113c3.127-0.818,5.547-2.828,7.26-6.031c0.82-1.415,1.434-2.96,1.844-4.636 c0.41-1.675,0.633-3.035,0.67-4.078c0.037-1.042,0.057-2.755,0.057-5.138v-2.793c-4.32,0-7.596,0.298-9.83,0.894 C56.338,42.077,53.062,46.21,53.062,52.615L53.062,52.615z"/><path fill="#FF9900" d="M99.979,88.586c0.15-0.299,0.373-0.596,0.672-0.895c1.861-1.266,3.648-2.121,5.361-2.568 c2.83-0.744,5.586-1.154,8.266-1.229c0.746-0.076,1.453-0.037,2.123,0.111c3.352,0.297,5.361,0.857,6.033,1.676 c0.297,0.447,0.445,1.117,0.445,2.01v0.783c0,2.605-0.707,5.678-2.121,9.215c-1.416,3.537-3.389,6.387-5.922,8.547 c-0.371,0.297-0.707,0.445-1.004,0.445c-0.15,0-0.299-0.037-0.447-0.111c-0.447-0.223-0.559-0.633-0.336-1.229 c2.756-6.479,4.133-10.984,4.133-13.518c0-0.818-0.148-1.414-0.445-1.787c-0.746-0.893-2.83-1.34-6.256-1.34 c-1.268,0-2.756,0.074-4.469,0.223c-1.861,0.225-3.574,0.447-5.139,0.672c-0.447,0-0.744-0.076-0.895-0.225 c-0.148-0.148-0.186-0.297-0.111-0.447C99.867,88.846,99.904,88.734,99.979,88.586L99.979,88.586z M0.223,86.688 c0.373-0.596,0.968-0.633,1.788-0.113c18.618,10.799,38.875,16.199,60.769,16.199c14.598,0,29.008-2.719,43.232-8.156 c0.371-0.148,0.912-0.371,1.619-0.67c0.709-0.297,1.211-0.521,1.508-0.67c1.117-0.447,1.992-0.223,2.625,0.67 c0.635,0.895,0.43,1.713-0.613,2.457c-1.342,0.969-3.055,2.086-5.139,3.352c-6.404,3.799-13.555,6.74-21.449,8.826 c-7.893,2.086-15.602,3.127-23.123,3.127c-11.618,0-22.603-2.029-32.954-6.088C18.134,101.563,8.862,95.846,0.67,88.475 C0.223,88.102,0,87.729,0,87.357C0,87.133,0.074,86.91,0.223,86.688L0.223,86.688z"/></g></svg>`,
			aliexpress: `<svg width="24" height="24" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" class="sb1c-svg-icon sb1c-svg-aliexpress"><path d="M6 118.468C6 56.356 56.356 6 118.468 6H393.53C455.643 6 506 56.356 506 118.468V393.53C505.999 455.643 455.643 506 393.53 506H118.468C56.356 505.999 6 455.643 6 393.53V118.468z" fill="#f90" fill-rule="nonzero"/><path d="M6 159.843c0-50.206 40.7-90.906 90.912-90.906h318.18c50.207 0 90.907 40.7 90.907 90.906V393.53C505.999 455.643 455.643 506 393.53 506H118.468C56.356 505.999 6 455.643 6 393.53V159.843z" fill="#e43225" fill-rule="nonzero"/><path d="M145.28 149.78c1.888 7.7.826 16.013 2.676 23.838 6.469-4.731 10.775-12.543 9.894-20.68-.132-14.563-16.513-25.976-30.22-21.076-8.618 2.463-14.993 10.2-16.437 18.938-1.725 10.006 4.282 20.237 13.22 24.812-.882-8.619-2.957-17.706-.638-26.137 3.537-9.194 18.23-9.007 21.506.306zm255.056 10.438c3.144-11.3-3.693-24.4-14.9-28.018-10.774-4.232-24.112 1.156-28.862 11.656-5.294 9.719-2.094 23.55 7.588 29.244 1.912-7.8.5-16.163 2.768-23.744 3.619-9.056 18.131-8.794 21.431.387 2.1 8.207.2 16.825-.593 25.106 6.575-2.03 10.675-8.312 12.562-14.606l.006-.025z" fill="#b32100" fill-rule="nonzero"/><path d="M366.962 149.35c-2.282 7.662-.87 15.95-2.77 23.75-5.637 33.862-28.312 64.13-59.012 79.3a109.319 109.319 0 01-98.506-.126c-30.418-15.13-52.912-45.143-58.693-78.643-1.85-7.838-.8-16.063-2.681-23.838-3.263-9.237-17.963-9.506-21.507-.312-2.306 8.512-.23 17.531.644 26.137 6.463 41.875 34.481 79.475 72.437 98.138a133.42 133.42 0 0056.032 13.8 133.357 133.357 0 0056.612-11.138c41.05-17.725 71.737-57.312 78.3-101.6.793-8.281 2.693-16.906.587-25.106-3.312-9.181-17.812-9.431-21.437-.381l-.006.019zM164.893 391.061v-56.324h33.294v7.062h-26.4v17.319h23.712v7.062h-23.712v17.656h28.25v7.063h-35.144v.162zM235.018 391.061L223.587 376.1l-11.438 14.962h-8.068l15.637-20.006-16.481-20.68h9.081l11.269 15.468 11.431-15.469h8.913l-15.638 20.681 14.794 20.006h-8.069zM254.18 385.011v27.744h-6.893v-41.531c0-10.594 8.069-21.862 20.681-21.862 12.781 0 22.362 8.075 22.362 21.356 0 12.95-9.75 21.856-20.85 21.856-5.38 0-12.612-2.35-15.3-7.563zm28.92-14.293c0-9.081-5.882-14.463-16.307-13.956-5.044.168-12.781 3.868-12.106 16.812.169 4.206 4.537 12.106 14.125 12.106 8.237 0 14.287-4.706 14.287-14.962zM296.218 350.374h6.894v4.369c3.362-3.869 8.575-5.213 14.125-5.213v7.4c-.838-.168-9.082-1.175-14.125 9.582v24.718h-6.894v-40.856zM319.087 370.718c0-11.769 8.406-21.356 20.012-21.356 14.456 0 19.838 9.587 19.838 21.862v3.363h-32.282c.507 7.73 7.4 11.768 13.788 11.6 4.706-.17 7.9-1.513 11.262-4.876l4.544 4.707c-4.206 4.037-9.587 6.725-16.144 6.725-12.275-.169-21.018-9.244-21.018-22.025zm19.506-14.463c-6.556 0-11.6 5.719-11.938 11.938h25.05c0-6.05-4.368-11.938-13.112-11.938zM362.468 385.349l5.05-4.544c-.169 0 2.519 2.694 2.856 2.863 1.175 1.006 2.35 1.681 3.869 2.018 4.368 1.175 12.275.838 12.943-5.212.338-3.363-2.18-5.213-5.043-6.394-3.7-1.343-7.731-1.85-11.431-3.531-4.2-1.85-6.894-5.044-6.894-9.75 0-12.275 17.487-14.294 25.387-8.575.338.338 4.2 3.869 4.038 3.869l-5.044 4.031c-2.525-3.025-4.881-4.537-10.263-4.537-2.687 0-6.387 1.175-7.056 4.037-1.012 4.031 3.532 5.544 6.556 6.388 4.038 1.006 8.407 1.68 11.938 3.868 4.875 3.025 6.056 9.581 4.206 14.625-2.019 5.55-8.075 7.738-13.456 7.906-6.387.332-11.937-1.68-16.475-6.225-.337 0-1.181-.837-1.181-.837zM397.949 385.349l5.044-4.544c-.17 0 2.525 2.694 2.862 2.863 1.175 1.006 2.35 1.681 3.863 2.018 4.375 1.175 12.275.838 12.95-5.212.337-3.363-2.188-5.213-5.044-6.394-3.7-1.343-7.738-1.85-11.438-3.531-4.2-1.85-6.893-5.044-6.893-9.75 0-12.275 17.487-14.294 25.393-8.575.338.338 4.2 3.869 4.032 3.869l-5.044 4.031c-2.519-3.025-4.875-4.537-10.256-4.537-2.688 0-6.388 1.175-7.063 4.037-1.006 4.031 3.531 5.544 6.563 6.388 4.03 1.006 8.406 1.68 11.937 3.868 4.875 3.025 6.05 9.581 4.2 14.625-2.012 5.55-8.069 7.738-13.45 7.906-6.387.332-11.937-1.68-16.481-6.225-.331 0-1.175-.837-1.175-.837zM430.73 350.368v-4.369h-1.512v-.844h4.037V346h-1.519v4.369h-1.006zM438.293 350.368v-4.031l-1.513 4.03h-.337l-1.513-4.03v4.03h-.844v-5.212h1.35l1.344 3.532 1.344-3.532h1.344v5.213h-1.175zM118.143 391.061l-5.043-13.45H85.862l-5.044 13.45h-7.23l21.855-56.324h7.907l21.687 56.324h-6.894zm-19-48.256l-10.256 27.913h21.356l-11.1-27.913zM129.58 334.737h7.063v56.33h-7.062zM147.237 351.212h7.063v39.85h-7.063zM161.03 338.268v-.675c-5.38-.169-9.755-4.538-9.924-9.919H150.1c-.17 5.381-4.544 9.75-9.92 9.919v.675c5.376.169 9.75 4.537 9.92 9.919h1.006c.169-5.382 4.544-9.75 9.925-9.92z" fill="#fff" fill-rule="nonzero"/></svg>`,
			temu: `<svg width="24" height="24" viewBox="0 0 256 256" class="sb1c-svg-icon sb1c-svg-temu"><g fill="#f50017" fill-rule="nonzero"><g transform="scale(5.12,5.12)"><path d="M15,5c-5.514,0 -10,4.486 -10,10v20c0,5.514 4.486,10 10,10h20c5.514,0 10,-4.486 10,-10v-20c0,-5.514 -4.486,-10 -10,-10zM18.59961,15.99805l0.56836,0.00977c0.748,0.623 1.29617,1.28833 1.70117,1.98633h0.56836c0.361,-0.102 0.67527,-0.2495 0.94727,-0.4375c0.114,-0.082 0.25858,-0.1065 0.39258,-0.0625c0.134,0.044 0.2392,0.14825 0.2832,0.28125c0.049,0.124 0.08008,0.21875 0.08008,0.21875c-0.003,0.191 -0.06964,0.3095 -0.18164,0.4375c-0.212,0.257 -0.25252,0.61511 -0.10352,0.91211c0.071,0.163 0.15338,0.34267 0.23438,0.51367c0.176,-0.025 0.36172,0.01672 0.51172,0.13672c0.29,0.231 0.33747,0.65531 0.10547,0.94531c-0.001,0 -1.11569,1.41339 -3.05469,1.40039c-0.008,0 -0.01544,-0.00095 -0.02344,-0.00195c-1.911,-0.082 -3.00781,-1.38281 -3.00781,-1.38281c-0.241,-0.282 -0.20778,-0.70627 0.07422,-0.94727c0.228,-0.195 0.54511,-0.20178 0.78711,-0.05078l0.40039,-1.39453c0,0 -0.10709,0.07206 -0.24609,0.16406c-0.353,0.235 -0.82205,0.18862 -1.12305,-0.10937c-0.041,-0.041 -0.083,-0.08205 -0.125,-0.12305c-0.306,-0.302 -0.35428,-0.77877 -0.11328,-1.13477c0.288,-0.406 0.66522,-0.84233 1.32422,-1.36133zM34.53516,16h3.90234c0.575,0 1.05709,0.43763 1.12109,1.01563c0.121,1.106 0.31455,2.86275 0.43555,3.96875c0.029,0.258 -0.05361,0.51794 -0.22461,0.71094c-0.171,0.194 -0.41488,0.30469 -0.67187,0.30469h-5.19531c-0.256,0 -0.49892,-0.11073 -0.66992,-0.30273c-0.171,-0.192 -0.25356,-0.44903 -0.22656,-0.70703c0.113,-1.102 0.29225,-2.8588 0.40625,-3.9668c0.06,-0.582 0.54505,-1.02344 1.12305,-1.02344zM30.02148,16.00195c0.562,-0.019 0.98087,0.45994 1.29688,0.83594c0.209,0.282 0.23912,0.6587 0.07813,0.9707c-0.015,0.029 -0.02892,0.05884 -0.04492,0.08984c-0.267,0.516 -0.40625,1.08892 -0.40625,1.66992v2.39648h-0.61719c0,-0.001 0.007,-1.49489 0,-2.08789c-0.006,-0.593 -0.30664,-0.5957 -0.30664,-0.5957c0,0 -0.79053,2.46859 -2.76953,2.68359c-0.943,0.102 -1.75652,-0.02764 -2.35352,-0.18164c-0.179,-0.057 -0.3035,-0.2202 -0.3125,-0.4082c-0.009,-0.188 0.09848,-0.36155 0.27148,-0.43555c0.789,-0.342 1.76172,-0.76367 1.76172,-0.76367l0.61523,0.29883c1.334,-0.272 1.84766,-1.78906 1.84766,-1.78906c0,0 -0.00055,-2.65259 0.93945,-2.68359zM10.43945,16.00781c0.791,-0.048 1.25203,0.11652 1.83203,0.60352c0.544,-0.428 0.99328,-0.65352 1.86328,-0.60352c0.068,0.754 -0.09824,1.45238 -0.61524,2.10938c0.77,1.267 1.19844,2.19363 1.52344,3.01562c0,0 -0.84048,1.26708 -2.77148,1.20508c-1.931,-0.062 -2.77148,-1.20508 -2.77148,-1.20508c0.528,-1.402 1.04564,-2.33563 1.55664,-3.01562c-0.451,-0.564 -0.58619,-1.27938 -0.61719,-2.10938zM35.2207,17.33789c-0.04214,-0.00716 -0.08661,-0.00684 -0.13086,0.00391c-0.177,0.043 -0.28614,0.22139 -0.24414,0.40039c0,0 0.12842,0.55505 0.48242,0.99805c0.262,0.328 0.6393,0.5918 1.1543,0.5918c0.515,0 0.8923,-0.2638 1.1543,-0.5918c0.354,-0.443 0.48438,-0.99805 0.48438,-0.99805c0.042,-0.179 -0.06714,-0.35839 -0.24414,-0.40039c-0.177,-0.042 -0.35448,0.06905 -0.39648,0.24805c0,0 -0.09547,0.40547 -0.35547,0.73047c-0.147,0.184 -0.35358,0.3457 -0.64258,0.3457c-0.289,0 -0.49363,-0.1607 -0.64062,-0.3457c-0.26,-0.325 -0.35547,-0.73047 -0.35547,-0.73047c-0.0315,-0.13425 -0.1392,-0.23048 -0.26562,-0.25195zM20.58594,20.26563c-0.355,-0.022 -0.68541,0.22228 -0.94141,0.48828c0.291,0.123 0.63406,0.22124 1.03906,0.24023c0.326,-0.001 0.61423,-0.06234 0.86523,-0.15234c-0.179,-0.238 -0.49689,-0.54717 -0.96289,-0.57617zM10,25h5c0.553,0 1,0.447 1,1c0,0.553 -0.447,1 -1,1h-1.5v5c0,0.553 -0.447,1 -1,1c-0.553,0 -1,-0.447 -1,-1v-5h-1.5c-0.553,0 -1,-0.447 -1,-1c0,-0.553 0.447,-1 1,-1zM18,25h4c0.553,0 1,0.447 1,1c0,0.553 -0.447,1 -1,1h-3v1h2.97461c0.553,0 1,0.447 1,1c0,0.553 -0.447,1 -1,1h-2.97461v1h3c0.553,0 1,0.447 1,1c0,0.553 -0.447,1 -1,1h-4c-0.553,0 -1,-0.447 -1,-1v-6c0,-0.553 0.447,-1 1,-1zM31.00586,25c0.10369,0.00066 0.20805,0.01653 0.31055,0.05078c0.409,0.137 0.68359,0.51822 0.68359,0.94922v6c0,0.553 -0.447,1 -1,1c-0.553,0 -1,-0.447 -1,-1v-3l-1.19922,1.59961c-0.188,0.252 -0.48383,0.39939 -0.79883,0.40039h-0.00195c-0.313,0 -0.60883,-0.14648 -0.79883,-0.39648l-1.21484,-1.60742l0.01367,3c0.002,0.552 -0.44214,1.00386 -0.99414,1.00586h-0.00586c-0.551,0 -0.998,-0.44409 -1,-0.99609l-0.02539,-6c-0.002,-0.43 0.27069,-0.81317 0.67969,-0.95117c0.406,-0.137 0.85519,-0.00125 1.11719,0.34375l2.22461,2.94141l2.20313,-2.93945c0.1935,-0.25875 0.49558,-0.40236 0.80664,-0.40039zM34,25h0.00391c0.553,0.002 0.99809,0.45191 0.99609,1.00391l-0.01562,3.47656c-0.002,0.406 0.15541,0.78822 0.44141,1.07422c0.282,0.283 0.67131,0.44531 1.07031,0.44531c0.829,0 1.50391,-0.67395 1.50391,-1.50195v-3.49805c0,-0.553 0.447,-1 1,-1c0.553,0 1,0.447 1,1v3.49805c0,1.931 -1.57095,3.50195 -3.50195,3.50195c-0.94,0 -1.82328,-0.3672 -2.48828,-1.0332c-0.664,-0.667 -1.02744,-1.55314 -1.02344,-2.49414l0.01367,-3.47656c0.002,-0.551 0.449,-0.99609 1,-0.99609z"></path></g></g></svg>`,
			alibaba: `<svg width="24" height="24" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" class="sb1c-svg-icon sb1c-svg-alibaba"><path d="M506 116v280c0 60.71-49.29 110-110 110H116C55.29 506 6 456.71 6 396V116C6 55.289 55.29 6 116 6h280c60.71 0 110 49.289 110 110z" fill="#ff5a00"/><path d="M310.05 143.5h15.694c22.062 1.25 45.487 5.35 63.056 19.794 14.031 11.362 19.975 30.787 16.531 48.287-2.644 13.057-8.662 25.094-15.144 36.6-13.143 22.775-29.3 43.563-44.674 64.838-2.75 3.519-4.907 7.825-4.625 12.406.25 3.631 3.03 6.575 6.293 7.869 6.319 2.569 13.313 2.062 19.957 1.694 20.993-2.2 41.225-8.57 61.25-14.957 1.525-.95 2.03.6 2.612 1.713-21.275 14.187-44.169 26.018-68.237 34.725-13.313 4.462-27.388 8.7-41.575 7.037-7.457-.744-14.932-5.187-17.27-12.618-2.893-9.675-1.83-20.394 2.357-29.538 6.369-14.281 16.25-26.55 25.625-38.938 15.538-20.368 31.575-40.624 43.775-63.262 4.031-8.031 8.331-17.781 4.331-26.644-3.775-8.175-11.968-12.987-19.818-16.618-13.932-6.232-28.794-9.982-43.444-14.144a575.641 575.641 0 00-6.6 4.394c5.094 3.887 10.187 7.78 15.231 11.737-19.281 3.475-38.494 7.363-57.475 12.2-28.912 7.175-57.131 16.781-85.094 26.969 2.732 5.437 5.438 10.9 8.032 16.412-6.32 6.988-12.594 14.05-18.913 21.044 15.188 4.538 31.55 5.163 47.038 1.731 13.243-2.962 25.693-9.306 35.812-18.356-2.756-3.425-6.231-6.181-9.981-8.45 12.294.256 23.475 10.975 23.5 23.406-2.406.013-4.8.032-7.175.044a49.042 49.042 0 00-2.181-7.894c-13.957 12.619-31.988 20.513-50.67 22.55-16.455 1.9-33.287-.368-48.774-6.156 1.044 9.581 2.087 19.119 3.056 28.7-8.794 3.425-16.969 8.381-24.281 14.356-5.813 5.069-11.575 10.9-13.794 18.494-2.131 6.688 1.338 14.281 7.194 17.869 7.106 4.4 15.394 6.437 23.594 7.619 10.806 1.412 21.73 1.293 32.587.53 21.319-1.574 42.388-5.58 63.125-10.6 2.063-.837 3.038 2.57.925 3.1-16.55 8.52-33.862 15.695-51.919 20.326-16.968 4.375-34.443 6.619-51.943 7.219-17.85-.55-36.807-4-50.95-15.694C86.58 344.775 81.044 331.256 81 317.856v-.718c.35-14.17 5.138-27.87 12.038-40.138 9.075-17.319 20.256-33.569 33.475-47.987 22.843-25.163 51.5-44.632 82.312-58.732 31.919-14.468 66.088-24.862 101.225-26.781z" fill="#fff" fill-rule="nonzero"/></svg>`,
			copy: `<svg width="12" height="12" xmlns="http://www.w3.org/2000/svg" shape-rendering="geometricPrecision" text-rendering="geometricPrecision" image-rendering="optimizeQuality" fill-rule="evenodd" clip-rule="evenodd" viewBox="0 0 467 512.22" class="sb1c-copy-svg"><path fill-rule="nonzero" d="M131.07 372.11c.37 1 .57 2.08.57 3.2 0 1.13-.2 2.21-.57 3.21v75.91c0 10.74 4.41 20.53 11.5 27.62s16.87 11.49 27.62 11.49h239.02c10.75 0 20.53-4.4 27.62-11.49s11.49-16.88 11.49-27.62V152.42c0-10.55-4.21-20.15-11.02-27.18l-.47-.43c-7.09-7.09-16.87-11.5-27.62-11.5H170.19c-10.75 0-20.53 4.41-27.62 11.5s-11.5 16.87-11.5 27.61v219.69zm-18.67 12.54H57.23c-15.82 0-30.1-6.58-40.45-17.11C6.41 356.97 0 342.4 0 326.52V57.79c0-15.86 6.5-30.3 16.97-40.78l.04-.04C27.51 6.49 41.94 0 57.79 0h243.63c15.87 0 30.3 6.51 40.77 16.98l.03.03c10.48 10.48 16.99 24.93 16.99 40.78v36.85h50c15.9 0 30.36 6.5 40.82 16.96l.54.58c10.15 10.44 16.43 24.66 16.43 40.24v302.01c0 15.9-6.5 30.36-16.96 40.82-10.47 10.47-24.93 16.97-40.83 16.97H170.19c-15.9 0-30.35-6.5-40.82-16.97-10.47-10.46-16.97-24.92-16.97-40.82v-69.78zM340.54 94.64V57.79c0-10.74-4.41-20.53-11.5-27.63-7.09-7.08-16.86-11.48-27.62-11.48H57.79c-10.78 0-20.56 4.38-27.62 11.45l-.04.04c-7.06 7.06-11.45 16.84-11.45 27.62v268.73c0 10.86 4.34 20.79 11.38 27.97 6.95 7.07 16.54 11.49 27.17 11.49h55.17V152.42c0-15.9 6.5-30.35 16.97-40.82 10.47-10.47 24.92-16.96 40.82-16.96h170.35z"/></svg>`,
			ok: `<svg width="12" height="12" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" xml:space="preserve" class="sb1c-status-svg sb1c-svg-ok"><g style="stroke: none; stroke-width: 0; stroke-dasharray: none; stroke-linecap: butt; stroke-linejoin: miter; stroke-miterlimit: 10; fill: none; fill-rule: nonzero; opacity: 1;" transform="translate(1.4065934065934016 1.4065934065934016) scale(2.81 2.81)"><path d="M 89.122 3.486 L 89.122 3.486 c -2.222 -3.736 -7.485 -4.118 -10.224 -0.742 L 33.202 59.083 c -1.118 1.378 -3.245 1.303 -4.262 -0.151 L 17.987 43.291 c -3.726 -5.322 -11.485 -5.665 -15.666 -0.693 l 0 0 c -2.883 3.428 -3.102 8.366 -0.533 12.036 L 24.206 86.65 c 2.729 3.897 8.503 3.89 11.222 -0.014 l 6.435 -9.239 L 88.87 10.265 C 90.28 8.251 90.378 5.598 89.122 3.486 z" style="stroke: none; stroke-width: 1; stroke-dasharray: none; stroke-linecap: butt; stroke-linejoin: miter; stroke-miterlimit: 10; fill: rgb(6,188,66); fill-rule: nonzero; opacity: 1;" transform=" matrix(1 0 0 1 0 0) " stroke-linecap="round" /></g></svg>`,
			error: `<svg width="12" height="12" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" baseProfile="basic" class="sb1c-status-svg sb1c-svg-error"><circle cx="8" cy="8" r="8" fill="#fe3155"/><polygon fill="#fff" points="11.536,10.121 9.414,8 11.536,5.879 10.121,4.464 8,6.586 5.879,4.464 4.464,5.879 6.586,8 4.464,10.121 5.879,11.536 8,9.414 10.121,11.536"/></svg>`,
			spinner: `<svg width="12" height="12" class="sb1c-spinner" viewBox="0 0 50 50"><circle cx="25" cy="25" r="20" fill="none" stroke="#0071dc" stroke-width="5" stroke-dasharray="90, 150" stroke-dashoffset="-35"></circle></svg>`
		};
		function debounce(fn, ms) {
			let timer;
			return function(...args) {
				clearTimeout(timer);
				timer = setTimeout(() => fn.apply(this, args), ms);
			};
		}
		function safeText(el) {
			return el ? (el.textContent || el.innerText || "").trim() : "";
		}
		/** Escapes text for use inside the HTML strings built below. */
		function escHtml(value) {
			return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
		}
		function buildEbayUrl(title) {
			return CardCore.buildSearchUrl("ebay", title);
		}
		function buildWalmartUrl(title) {
			return CardCore.buildSearchUrl("walmart", title);
		}
		function buildAliUrl(title) {
			return CardCore.buildSearchUrl("aliexpress", title);
		}
		function buildTemuUrl(title) {
			return CardCore.buildSearchUrl("temu", title);
		}
		function buildAlibabaUrl(title) {
			return CardCore.buildSearchUrl("alibaba", title);
		}
		function getSupplierKey() {
			return CardCore.getMarketplace(location.hostname);
		}
		function getQid() {
			const qidMatch = /[?&]qid=(\d+)/.exec(location.search);
			return qidMatch ? qidMatch[1] : "";
		}
		function readUpcFromDom(root) {
			const entries = (root || document).querySelectorAll(".prodDetSectionEntry");
			for (let i = 0; i < entries.length; i++) {
				const labelEl = entries[i].querySelector("th") || entries[i].querySelector(".prodDetSectionLabel");
				const valEl = entries[i].querySelector(".prodDetAttrValue") || entries[i].querySelector("td");
				if (labelEl && valEl && labelEl.textContent.trim().toLowerCase() === "upc") {
					const upc = valEl.textContent.trim().split(/\s+/)[0];
					if (/^\d{6,14}$/.test(upc)) return upc;
				}
			}
			const rows = (root || document).querySelectorAll("tr");
			for (let i = 0; i < rows.length; i++) {
				const cells = rows[i].querySelectorAll("td, th");
				if (cells.length >= 2 && cells[0].textContent.trim().toLowerCase() === "upc") {
					const upc = cells[1].textContent.trim().split(/\s+/)[0];
					if (/^\d{6,14}$/.test(upc)) return upc;
				}
			}
			return "";
		}
		function readBrandFromDom(root) {
			const doc = root || document;
			const BRAND_LABELS = [
				"brand",
				"marke",
				"marque",
				"marka",
				"marca",
				"marchio",
				"merk"
			];
			const entries = doc.querySelectorAll(".prodDetSectionEntry");
			for (let i = 0; i < entries.length; i++) {
				const labelEl = entries[i].querySelector("th") || entries[i].querySelector(".prodDetSectionLabel");
				const valEl = entries[i].querySelector(".prodDetAttrValue") || entries[i].querySelector("td");
				if (labelEl && valEl && BRAND_LABELS.includes(labelEl.textContent.trim().toLowerCase())) {
					const brand = valEl.textContent.trim();
					if (brand && brand.toLowerCase() !== "does not apply") return brand;
				}
			}
			const poBrand = doc.querySelector(".po-brand .a-span9, .po-brand td:last-child");
			if (poBrand) {
				const brand = safeText(poBrand);
				if (brand) return brand;
			}
			const byline = doc.querySelector("#bylineInfo");
			if (byline) {
				const full = safeText(byline);
				const storeMatch = full.match(/visit the (.+?) store/i);
				if (storeMatch) return storeMatch[1].trim();
				const brandMatch = full.match(/brand[:\s]+(.+)/i);
				if (brandMatch) return brandMatch[1].split("\n")[0].trim();
				const byMatch = full.match(/^by\s+(.+)/i);
				if (byMatch) return byMatch[1].trim();
			}
			const brandEl = doc.querySelector("#brand");
			if (brandEl) {
				const brand = safeText(brandEl);
				if (brand) return brand;
			}
			return "";
		}
		function drainFetchQueue() {
			while (_fetchActive < FETCH_CONCURRENCY && _fetchQueue.length) {
				const { url, onResult } = _fetchQueue.shift();
				_fetchActive++;
				fetch(url, {
					credentials: "include",
					signal: _fetchAbortCtrl.signal
				}).then(function(response) {
					return response.ok ? response.text() : null;
				}).then(function(html) {
					if (html) onResult(html);
				}).catch(function() {}).finally(function() {
					_fetchActive--;
					drainFetchQueue();
				});
			}
		}
		function queuedFetch(url, onResult) {
			if (!url) return;
			_fetchQueue.push({
				url,
				onResult
			});
			drainFetchQueue();
		}
		function fetchAmazonQty(asin, wrapperEl) {
			if (!asin) return;
			queuedFetch("/gp/product/ajax/aodAjaxMain/ref=dp_aod_NEW_mbc?asin=" + asin + "&m=&qid=" + getQid() + "&smid=&sourcecustomerorglistid=&sourcecustomerorglistitemid=&sr=&pc=dp", function(html) {
				if (!document.contains(wrapperEl)) return;
				const doc = new DOMParser().parseFromString(html, "text/html");
				function sellerQty(offerEl) {
					const opts = offerEl.querySelectorAll("[id^=\"aod-offer-qty-component-\"] .aod-qty-option");
					return opts.length === 0 ? 1 : opts.length;
				}
				let totalQty = 0, sellerCount = 0;
				const pinned = doc.querySelector("#aod-pinned-offer");
				if (pinned) {
					totalQty += sellerQty(pinned);
					sellerCount++;
				}
				doc.querySelectorAll("#aod-offer-list #aod-offer").forEach(function(offerEl) {
					totalQty += sellerQty(offerEl);
					sellerCount++;
				});
				if (totalQty <= 0) return;
				const display = String(totalQty) + (sellerCount > 9 ? "+" : "");
				const qtyEl = wrapperEl.querySelector(".sb1c-qty-val");
				if (qtyEl) {
					qtyEl.textContent = display;
					qtyEl.style.fontStyle = "normal";
					qtyEl.style.color = "#000";
				}
			});
		}
		function updateCardLinks(wrapperEl, title) {
			if (!title) return;
			wrapperEl.querySelectorAll("a.sb1c-link-a").forEach(function(link) {
				const svg = link.querySelector("svg");
				if (!svg) return;
				const classes = svg.className.baseVal || svg.className || "";
				let newHref = "#";
				let btnTitle = "";
				if (classes.includes("sb1c-svg-ebay")) {
					newHref = buildEbayUrl(title);
					btnTitle = "Search on eBay";
				} else if (classes.includes("sb1c-svg-walmart")) {
					newHref = buildWalmartUrl(title);
					btnTitle = "Search on Walmart";
				} else if (classes.includes("sb1c-svg-amazon")) {
					newHref = CardCore.buildSearchUrl("amazon", title);
					btnTitle = "Search on Amazon";
				} else if (classes.includes("sb1c-svg-aliexpress")) {
					newHref = buildAliUrl(title);
					btnTitle = "Search on AliExpress";
				} else if (classes.includes("sb1c-svg-temu")) {
					newHref = buildTemuUrl(title);
					btnTitle = "Search on Temu";
				} else if (classes.includes("sb1c-svg-alibaba")) {
					newHref = buildAlibabaUrl(title);
					btnTitle = "Search on Alibaba";
				}
				if (newHref !== "#") {
					link.setAttribute("href", newHref);
					link.setAttribute("title", btnTitle);
				}
			});
		}
		function fetchProductPageData(url, asin, supplier, wrapperEl, data) {
			const fetchUrl = url || (asin ? "https://www.amazon.com/dp/" + asin : null);
			if (!fetchUrl) return;
			queuedFetch(fetchUrl, function(html) {
				if (!document.contains(wrapperEl)) return;
				const doc = new DOMParser().parseFromString(html, "text/html");
				let upc = "", brand = "", detailTitle = "";
				if (supplier === "amazon") {
					upc = readUpcFromDom(doc);
					brand = readBrandFromDom(doc);
					detailTitle = safeText(doc.querySelector("#productTitle"));
				} else {
					const gtinEl = doc.querySelector("[itemprop=\"gtin13\"]");
					if (gtinEl) upc = (gtinEl.getAttribute("content") || gtinEl.textContent).trim();
					if (!upc) doc.querySelectorAll("tr, [data-testid=\"product-spec-row\"]").forEach(function(row) {
						if (upc) return;
						const cells = row.querySelectorAll("td, th, span");
						if (cells.length >= 2) {
							const label = cells[0].textContent.trim().toLowerCase();
							if (label === "upc" || label === "gtin") upc = cells[1].textContent.trim().split(/\s+/)[0];
						}
					});
					const wmBrand = doc.querySelector("[itemprop=\"brand\"] [itemprop=\"name\"], .prod-brandName");
					if (wmBrand) brand = safeText(wmBrand);
					detailTitle = safeText(doc.querySelector("[itemprop=\"name\"][data-testid], h1.prod-ProductTitle, [data-testid=\"product-title\"], h1"));
				}
				if (data) {
					if (upc) data.upc = upc;
					if (brand) data.brand = brand;
					if (detailTitle) {
						data.title = detailTitle;
						updateCardLinks(wrapperEl, detailTitle);
					}
				}
				const upcEl = wrapperEl.querySelector(".sb1c-upc-val");
				const upcRow = wrapperEl.querySelector(".sb1c-upc-row");
				if (upcEl) if (upc && /^\d{6,14}$/.test(upc)) {
					upcEl.textContent = upc;
					upcEl.style.fontStyle = "normal";
					upcEl.style.color = "#000";
					const copyBtn = upcEl.closest(".sb1c-row") && upcEl.closest(".sb1c-row").querySelector(".sb1c-copy-btn");
					if (copyBtn) {
						copyBtn.dataset.copy = upc;
						copyBtn.style.opacity = "1";
					}
				} else {
					const row = upcRow || upcEl.closest(".sb1c-row");
					if (row) row.style.display = "none";
				}
				if (brand) {
					const brandVal = wrapperEl.querySelector(".sb1c-brand-val");
					const brandRow = wrapperEl.querySelector(".sb1c-brand-row");
					if (brandVal) {
						brandVal.textContent = brand;
						if (brandRow) brandRow.style.display = "";
					}
				}
			});
		}
		const SUPPLIERS = {
			amazon: {
				marketplace: "amazon",
				matchListingPage() {
					const path = location.pathname, query = location.search;
					return /^\/s(\/|$|\?)/.test(path) || /^\/b(\/|$|\?)/.test(path) || /gp\/browse/.test(path) || /\/stores\//.test(path) || /\/Best-Sellers-/.test(path) || query.includes("&k=") || query.includes("?k=");
				},
				matchDetailPage() {
					return /\/dp\/[A-Z0-9]{10}/i.test(location.pathname) || /\/gp\/product\/[A-Z0-9]{10}/i.test(location.pathname) || !!document.querySelector("#productTitle");
				},
				findContainers() {
					const items = document.querySelectorAll("[data-component-type=\"s-search-result\"][data-asin]:not([data-asin=\"\"]),[data-component-type=\"sp-sponsored-result\"][data-asin]:not([data-asin=\"\"])");
					if (items.length) return items;
					return document.querySelectorAll(".s-result-list > [data-asin]:not([data-asin=\"\"]),.s-search-results > [data-asin]:not([data-asin=\"\"])");
				},
				extract(el) {
					const asin = el.dataset.asin || "";
					const titleEl = el.querySelector("h2 a span") || el.querySelector("span.a-size-medium") || el.querySelector("span.a-size-base-plus") || el.querySelector("[data-cy=\"title-recipe-title\"]");
					const linkEl = el.querySelector("h2 a[href]") || el.querySelector("a.a-link-normal[href*=\"/dp/\"]");
					let title = safeText(titleEl);
					if (!title && linkEl) title = safeText(linkEl);
					const imgEl = el.querySelector("img.s-image");
					const rawHref = linkEl ? linkEl.getAttribute("href") : "";
					const url = rawHref.startsWith("http") ? rawHref.split("?")[0] : rawHref ? "https://www.amazon.com" + rawHref.split("?")[0] : "https://www.amazon.com/dp/" + asin;
					const prime = !!(el.querySelector(".a-icon-prime") || el.querySelector("[aria-label=\"Amazon Prime\"]"));
					return {
						supplier: "amazon",
						productId: asin,
						asin,
						title,
						image: imgEl ? imgEl.src : "",
						url,
						brand: "",
						prime,
						primeOrShipping: prime ? "Prime" : "",
						idLabel: "ASIN",
						upc: ""
					};
				},
				extractFromDetailPage() {
					const asin = document.querySelector("#ASIN")?.value || document.querySelector("input[name=\"ASIN\"]")?.value || document.querySelector("[data-asin]")?.dataset.asin || (/\/dp\/([A-Z0-9]{10})/i.exec(location.pathname) || [])[1] || "";
					const title = safeText(document.querySelector("#productTitle"));
					const prime = !!(document.querySelector("#desktop_buybox .a-icon-prime") || document.querySelector("#buybox .a-icon-prime") || document.querySelector(".a-icon-prime"));
					const imgEl = document.querySelector("#landingImage") || document.querySelector("#imgBlkFront");
					const brand = readBrandFromDom(document);
					const upc = readUpcFromDom(document);
					return {
						supplier: "amazon",
						productId: asin,
						asin,
						title,
						image: imgEl ? imgEl.src : "",
						url: location.href.split("?")[0],
						brand,
						prime,
						primeOrShipping: prime ? "Prime" : "",
						idLabel: "ASIN",
						upc
					};
				},
				insertCard(container, wrapper) {
					let el;
					el = container.querySelector(".s-title-instructions-style");
					if (el) {
						el.appendChild(wrapper);
						return;
					}
					el = container.querySelector("h2 > a");
					if (el?.parentElement?.parentElement) {
						el.parentElement.parentElement.appendChild(wrapper);
						return;
					}
					el = container.querySelector("div.a-section.a-spacing-none a.a-link-normal");
					if (el?.parentElement?.parentElement) {
						el.parentElement.parentElement.appendChild(wrapper);
						return;
					}
					el = container.querySelector("div.sg-row:nth-child(2)>div:nth-child(2)");
					if (el?.parentElement) {
						el.parentElement.insertBefore(wrapper, el);
						wrapper.style.paddingLeft = "12px";
						return;
					}
					el = container.querySelector("img.s-image");
					if (el?.parentNode?.parentNode?.parentNode) {
						el.parentNode.parentNode.parentNode.appendChild(wrapper);
						return;
					}
					container.appendChild(wrapper);
				},
				insertCardOnDetailPage(wrapper) {
					function insertAfter(anchor) {
						if (!anchor || !anchor.parentNode) return false;
						anchor.parentNode.insertBefore(wrapper, anchor.nextSibling);
						return true;
					}
					const titleSection = document.querySelector("#titleSection");
					if (titleSection && insertAfter(titleSection.parentElement || titleSection)) return;
					if (insertAfter(document.querySelector("#productTitle"))) return;
					const featureBullets = document.querySelector("#feature-bullets");
					if (featureBullets?.parentNode) {
						featureBullets.parentNode.insertBefore(wrapper, featureBullets);
						return;
					}
					const centerColumn = document.querySelector("#centerCol");
					if (centerColumn) centerColumn.insertBefore(wrapper, centerColumn.firstChild);
				}
			},
			walmart: {
				marketplace: "walmart",
				matchListingPage() {
					const path = location.pathname;
					return /^\/search(\/|$|\?)/.test(path) || /^\/browse(\/|$)/.test(path) || /^\/cp\//.test(path) || location.search.includes("?q=") || location.search.includes("&q=");
				},
				matchDetailPage() {
					return /^\/ip\//.test(location.pathname) || !!document.querySelector("[itemprop=\"name\"][data-testid], h1.prod-ProductTitle, [data-testid=\"product-title\"]");
				},
				findContainers() {
					const byItemId = document.querySelectorAll("[data-item-id]");
					if (byItemId.length) return byItemId;
					return document.querySelectorAll("[data-testid=\"list-view\"] > div, [data-testid=\"search-result-listview-item\"]");
				},
				extract(el) {
					const dataId = el.dataset.itemId || "";
					const linkEl = el.querySelector("a[href*=\"/ip/\"]");
					const rawHref = linkEl ? linkEl.getAttribute("href") : "";
					const idMatch = /\/ip\/(?:[^/?#]+\/)?(\d{6,12})/.exec(rawHref);
					const productId = dataId || (idMatch ? idMatch[1] : "");
					const titleEl = el.querySelector("[data-automation-id=\"product-title\"]") || el.querySelector("[data-testid=\"product-title\"]") || el.querySelector("a[link-identifier=\"productName\"] span");
					const imgEl = el.querySelector("img[data-testid], .hover-zoom-hero-image img, img[loading=\"lazy\"]");
					const url = rawHref ? rawHref.startsWith("http") ? rawHref.split("?")[0] : "https://www.walmart.com" + rawHref.split("?")[0] : productId ? "https://www.walmart.com/ip/" + productId : "";
					const brandEl = el.querySelector("[data-automation-id=\"product-brand\"]");
					let stockQty = "";
					const fulfillEl = el.querySelector("[data-automation-id=\"fulfillment-badge\"]") || el.querySelector("[data-testid=\"product-availability\"]") || el.querySelector("[data-automation-id=\"product-stock-status\"]");
					if (fulfillEl) {
						const stockText = safeText(fulfillEl);
						const leftMatch = stockText.match(/only\s+(\d+)\s+left/i) || stockText.match(/(\d+)\s+left/i);
						if (leftMatch) stockQty = leftMatch[1];
						else if (/out\s+of\s+stock/i.test(stockText)) stockQty = "Out";
						else if (/limited/i.test(stockText)) stockQty = "Limited";
						else if (stockText) stockQty = "In Stock";
					}
					return {
						supplier: "walmart",
						productId,
						title: safeText(titleEl),
						image: imgEl ? imgEl.src : "",
						url,
						brand: safeText(brandEl),
						primeOrShipping: "",
						idLabel: "Item ID",
						stockQty,
						upc: ""
					};
				},
				extractFromDetailPage() {
					const pathMatch = /\/ip\/(?:[^/?#]+\/)?(\d{6,12})/.exec(location.pathname);
					const productId = pathMatch ? pathMatch[1] : "";
					const titleEl = document.querySelector("h1.prod-ProductTitle") || document.querySelector("[itemprop=\"name\"]") || document.querySelector("[data-testid=\"product-title\"]") || document.querySelector("h1");
					const brandEl = document.querySelector("[itemprop=\"brand\"] [itemprop=\"name\"]") || document.querySelector("[data-automation-id=\"product-brand\"]") || document.querySelector(".prod-brandName");
					const imgEl = document.querySelector("[data-testid=\"hero-image\"] img") || document.querySelector(".prod-hero-image img") || document.querySelector("[data-automation-id=\"image-section\"] img");
					let upc = "";
					const gtinEl = document.querySelector("[itemprop=\"gtin13\"]");
					if (gtinEl) upc = (gtinEl.getAttribute("content") || gtinEl.textContent).trim();
					if (!upc) document.querySelectorAll("[data-testid=\"product-spec-row\"], tr").forEach(function(row) {
						if (upc) return;
						const cells = row.querySelectorAll("td, th, span");
						if (cells.length >= 2) {
							const label = cells[0].textContent.trim().toLowerCase();
							if (label === "upc" || label === "gtin") upc = cells[1].textContent.trim().split(/\s+/)[0];
						}
					});
					let stockQty = "";
					const availEl = document.querySelector("[data-automation-id=\"fulfillment-badge\"], [data-testid=\"product-availability\"]");
					if (availEl) {
						const stockText = safeText(availEl);
						const leftMatch = stockText.match(/only\s+(\d+)\s+left/i) || stockText.match(/(\d+)\s+left/i);
						if (leftMatch) stockQty = leftMatch[1];
						else if (/out\s+of\s+stock/i.test(stockText)) stockQty = "Out";
						else if (/limited/i.test(stockText)) stockQty = "Limited";
						else if (stockText) stockQty = "In Stock";
					}
					return {
						supplier: "walmart",
						productId,
						title: safeText(titleEl),
						image: imgEl ? imgEl.src : "",
						url: location.href.split("?")[0],
						brand: safeText(brandEl),
						primeOrShipping: "",
						idLabel: "Item ID",
						stockQty,
						upc
					};
				},
				insertCard(container, wrapper) {
					const parent = container.parentNode;
					if (container.nextSibling && parent) parent.insertBefore(wrapper, container.nextSibling);
					else if (parent) parent.appendChild(wrapper);
					else container.appendChild(wrapper);
				},
				insertCardOnDetailPage(wrapper) {
					function insertAfter(anchor) {
						if (!anchor || !anchor.parentNode) return false;
						anchor.parentNode.insertBefore(wrapper, anchor.nextSibling);
						return true;
					}
					if (insertAfter(document.querySelector("div > section > [itemprop=\"name\"]"))) return;
					if (insertAfter(document.querySelector("h1.prod-ProductTitle") || document.querySelector("h1[itemprop=\"name\"]"))) return;
					const titleEl = document.querySelector("[data-testid=\"product-title\"], [data-automation-id=\"product-title\"]");
					if (titleEl) insertAfter(titleEl.closest("section") || titleEl);
				}
			},
			aliexpress: {
				marketplace: "aliexpress",
				matchListingPage() {
					const p = location.pathname;
					return p === "/" || p === "/index.html" || /^\/w\/wholesale-/i.test(p) || /^\/wholesale/i.test(p) || /^\/category\//i.test(p) || location.search.includes("SearchText=") || location.search.includes("searchText=") || location.search.includes("trafficChannel=main") || !!document.querySelector("a[href*=\"/item/\"]");
				},
				matchDetailPage() {
					return /\/item\/\d+(?:\.html)?/i.test(location.pathname) || !!document.querySelector("[data-pl=\"product-title\"], h1");
				},
				findContainers() {
					function normalizeHref(href) {
						if (!href) return "";
						try {
							return new URL(href, location.origin || "https://www.aliexpress.com").href.split("?")[0];
						} catch (_) {
							return href.split("?")[0];
						}
					}
					function uniqueProductLinkCount(el) {
						if (!el?.querySelectorAll) return 0;
						return new Set(Array.from(el.querySelectorAll("a[href*=\"/item/\"]")).map((link) => normalizeHref(link.getAttribute("href"))).filter(Boolean)).size;
					}
					function hasProductText(el) {
						if (!el?.querySelectorAll) return false;
						const text = safeText(el);
						const hasTitleLink = Array.from(el.querySelectorAll("a[href*=\"/item/\"]")).some((link) => safeText(link).replace(/\s+/g, " ").trim().length > 12);
						const hasCommerceText = /(?:BDT|US\s*\$|\$|€|£|sold|shipping|Choice|SuperDeals|AliExpress)/i.test(text);
						return hasTitleLink || hasCommerceText;
					}
					function findProductCard(node) {
						let current = node;
						let best = null;
						for (let depth = 0; current && depth < 8; depth += 1, current = current.parentElement) {
							if (!current.querySelectorAll) continue;
							if (uniqueProductLinkCount(current) > 4) break;
							if (current.matches?.("[data-product-id], [data-item-id]") || hasProductText(current)) best = current;
						}
						return best || node.closest?.("[data-product-id], [data-item-id], [class*=\"product\"], [class*=\"item\"], li, div") || node;
					}
					const selectors = [
						"[data-product-id]",
						"[data-item-id]",
						"a[href*=\"/item/\"][href*=\".html\"]",
						"a[href*=\"/item/\"]"
					];
					const cards = /* @__PURE__ */ new Set();
					selectors.forEach((selector) => {
						document.querySelectorAll(selector).forEach((node) => {
							const card = findProductCard(node);
							if (card && card.querySelector && (card.matches?.("a[href*=\"/item/\"]") || card.querySelector("a[href*=\"/item/\"]"))) cards.add(card);
						});
					});
					return Array.from(cards);
				},
				isMeaningfulProductTitle(text) {
					const value = String(text || "").replace(/\s+/g, " ").trim();
					if (value.length < 10) return false;
					if (/^(aliexpress|choice|superdeals|ad|sponsored|free shipping)$/i.test(value)) return false;
					if (/^(top selling on aliexpress|premium quality|best price in similar deals)$/i.test(value)) return false;
					if (/^(?:BDT|US\s*\$|\$|€|£)\s*[\d,.]+/i.test(value)) return false;
					return /[a-z0-9]/i.test(value);
				},
				readProductLinkTitle(link) {
					if (!link) return "";
					return [
						safeText(link),
						link.getAttribute("title"),
						link.getAttribute("aria-label"),
						link.querySelector("img[alt]")?.getAttribute("alt"),
						link.querySelector("img[title]")?.getAttribute("title")
					].map((value) => String(value || "").replace(/\s+/g, " ").trim()).find((value) => this.isMeaningfulProductTitle(value)) || "";
				},
				findProductTitleLink(el) {
					return Array.from(el.querySelectorAll?.("a[href*=\"/item/\"]") || []).find((link) => this.readProductLinkTitle(link)) || null;
				},
				extract(el) {
					const linkEl = this.findProductTitleLink(el) || el.querySelector("a[href*=\"/item/\"]") || el.closest?.("a[href*=\"/item/\"]");
					const rawHref = linkEl ? linkEl.getAttribute("href") : "";
					let url = "";
					if (rawHref) try {
						url = new URL(rawHref, location.origin || "https://www.aliexpress.com").href.split("?")[0];
					} catch (_) {
						url = rawHref.startsWith("http") ? rawHref.split("?")[0] : "https://www.aliexpress.com" + rawHref.split("?")[0];
					}
					const productId = (/\/item\/(\d+)(?:\.html)?/i.exec(url) || [])[1] || el.dataset.productId || el.dataset.itemId || "";
					const titleEl = this.findProductTitleLink(el) || el.querySelector("[class*=\"title\"] a[href*=\"/item/\"]") || el.querySelector("[class*=\"title\"]") || el.querySelector("h1, h2, h3") || linkEl;
					const title = this.readProductLinkTitle(titleEl) || (this.isMeaningfulProductTitle(safeText(titleEl)) ? safeText(titleEl) : "") || (this.isMeaningfulProductTitle(titleEl?.getAttribute?.("title")) ? titleEl.getAttribute("title") : "") || this.readProductLinkTitle(linkEl);
					const imgEl = el.querySelector("img[src], img[data-src]");
					const priceEl = el.querySelector("[class*=\"price\"]") || el.querySelector("[class*=\"sale\"]") || el.querySelector("[class*=\"amount\"]");
					return {
						supplier: "aliexpress",
						productId,
						title,
						searchQuery: CardCore.cleanSearchQuery(title),
						image: imgEl ? imgEl.src || imgEl.getAttribute("data-src") || "" : "",
						url,
						price: safeText(priceEl),
						brand: "",
						primeOrShipping: "",
						idLabel: "Product ID",
						stockQty: "",
						upc: ""
					};
				},
				extractFromDetailPage() {
					let scraped = null;
					try {
						if (window.SSAliExpressScraper?.extractProductDocument) scraped = window.SSAliExpressScraper.extractProductDocument(document, location.href);
					} catch (err) {
						console.warn("[SellerSuit] AliExpress card scrape fallback:", err?.message || err);
					}
					const productId = scraped?.sourceId || scraped?.productId || (/\/item\/(\d+)(?:\.html)?/i.exec(location.pathname) || [])[1] || "";
					const title = scraped?.title || safeText(document.querySelector("[data-pl=\"product-title\"]")) || safeText(document.querySelector("h1")) || document.querySelector("meta[property=\"og:title\"]")?.getAttribute("content") || "";
					const image = scraped?.mainImage || Array.isArray(scraped?.images) && scraped.images[0] || document.querySelector("meta[property=\"og:image\"]")?.getAttribute("content") || document.querySelector("img[src*=\"alicdn\"]")?.src || "";
					const price = scraped?.price ? [scraped.currency, scraped.price].filter(Boolean).join(" ") : safeText(document.querySelector("[class*=\"price\"]"));
					const seller = scraped?.seller?.name || "";
					const shipping = scraped?.shipping?.text || "";
					const stockQty = Array.isArray(scraped?.variants) && scraped.variants.some((variant) => variant.quantity > 0) ? "In Stock" : "";
					return {
						supplier: "aliexpress",
						productId,
						idLabel: "Product ID",
						title,
						searchQuery: CardCore.cleanSearchQuery(title),
						price,
						currency: scraped?.currency || "",
						image,
						url: location.href.split("?")[0],
						seller,
						brand: seller,
						primeOrShipping: shipping,
						stockQty,
						upc: ""
					};
				},
				insertCard(container, wrapper) {
					wrapper.style.display = "block";
					wrapper.style.visibility = "visible";
					wrapper.style.opacity = "1";
					wrapper.style.position = "relative";
					wrapper.style.zIndex = "2147483000";
					container.appendChild(wrapper);
				},
				insertCardOnDetailPage(wrapper) {
					function insertAfter(anchor) {
						if (!anchor || !anchor.parentNode) return false;
						anchor.parentNode.insertBefore(wrapper, anchor.nextSibling);
						return true;
					}
					const title = document.querySelector("[data-pl=\"product-title\"]") || document.querySelector("[class*=\"title--wrap\"]") || document.querySelector("[class*=\"product-title\"]") || document.querySelector("h1");
					if (insertAfter(title?.closest?.("[class*=\"title\"]") || title)) return;
					const price = document.querySelector("[class*=\"price\"]");
					if (insertAfter(price?.closest?.("[class*=\"price\"]") || price)) return;
					const buyBox = document.querySelector("[class*=\"buy\"]") || document.querySelector("[class*=\"action\"]") || document.querySelector("main");
					if (buyBox) {
						buyBox.insertBefore(wrapper, buyBox.firstChild);
						return;
					}
					document.body.prepend(wrapper);
				}
			},
			ebay: {
				marketplace: "ebay",
				matchListingPage() {
					const path = location.pathname;
					return path === "/" || path === "/index.html" || /^\/sch\b/i.test(path) || /^\/b\b/i.test(path) || /^\/str\b/i.test(path) || /^\/deals\b/i.test(path);
				},
				matchDetailPage() {
					return CardCore.isEbayItemUrl(location.href);
				},
				findContainers() {
					return document.querySelectorAll(".s-card, .s-item, .hl-card, .hl-item, [data-testid=\"carousel-card\"]");
				},
				extract(el) {
					const linkEl = el.querySelector(".su-card-container__header a[href*=\"/itm/\"]") || el.querySelector("a.s-item__link") || el.querySelector("a.s-card__link[href*=\"/itm/\"]") || el.querySelector("a[href*=\"/itm/\"]");
					const rawHref = linkEl ? linkEl.getAttribute("href") : "";
					const productId = CardCore.extractEbayItemId(rawHref);
					const title = safeText(el.querySelector(".s-card__title") || el.querySelector(".s-item__title") || el.querySelector(".s-item__title span") || el.querySelector(".hl-item__title") || el.querySelector(".hl-card__title") || el.querySelector("h3") || linkEl);
					const imgEl = el.querySelector("img.s-card__image, .s-item__image-img img, img.s-item__image, .s-item__image-wrapper img, img");
					const price = safeText(el.querySelector(".s-card__price") || el.querySelector(".s-item__price") || el.querySelector(".hl-item__price") || el.querySelector(".hl-card__price"));
					const seller = safeText(el.querySelector(".s-item__seller-info") || el.querySelector(".s-item__username"));
					return {
						supplier: "ebay",
						productId,
						idLabel: "Item ID",
						title,
						searchQuery: CardCore.cleanSearchQuery(title),
						image: imgEl ? imgEl.src : "",
						url: rawHref ? rawHref.split("?")[0] : "",
						price,
						seller,
						brand: "",
						condition: ""
					};
				},
				extractFromDetailPage() {
					const data = CardCore.extractEbayProduct(document, location.href);
					data._isDetailPage = true;
					return data;
				},
				insertCard(container, wrapper) {
					if (container.classList && container.classList.contains("s-card")) {
						const attrs = container.querySelector(".su-card-container__attributes");
						if (attrs && attrs.parentNode) {
							attrs.parentNode.insertBefore(wrapper, attrs);
							return;
						}
					}
					if (container.classList && container.classList.contains("s-item")) {
						const price = container.querySelector(".s-item__price");
						if (price && price.parentNode) {
							price.parentNode.insertBefore(wrapper, price);
							return;
						}
					}
					const hlTitle = container.querySelector(".hl-item__title, .hl-card__title");
					if (hlTitle && hlTitle.parentNode) {
						hlTitle.parentNode.insertBefore(wrapper, hlTitle.nextSibling);
						return;
					}
					container.appendChild(wrapper);
				},
				insertCardOnDetailPage(wrapper) {
					function insertAfter(anchor) {
						if (!anchor || !anchor.parentNode) return false;
						anchor.parentNode.insertBefore(wrapper, anchor.nextSibling);
						return true;
					}
					if (insertAfter(document.querySelector(".vim.x-item-title") || document.querySelector("[data-testid=\"x-item-title\"]") || document.querySelector(".x-item-title") || document.querySelector("h1.x-item-title__mainTitle")?.parentElement)) return;
					if (insertAfter(document.querySelector("h1.x-item-title__mainTitle") || document.querySelector("h1[itemprop=\"name\"]") || document.querySelector("h1#itemTitle"))) return;
					const buyBox = document.querySelector("[data-testid=\"x-buybox\"]") || document.querySelector(".x-buybox") || document.querySelector(".vim.x-buybox");
					if (buyBox?.parentNode) buyBox.parentNode.insertBefore(wrapper, buyBox);
				}
			}
		};
		function buildCardHTML(data) {
			const key = data.supplier;
			const title = data.searchQuery || data.title || "";
			function linkBtn(href, svgMarkup, btnTitle) {
				return "<a href=\"" + escHtml(href) + "\" target=\"_blank\" rel=\"noopener noreferrer\" class=\"sb1c-link-a\" title=\"" + escHtml(btnTitle) + "\" aria-label=\"" + escHtml(btnTitle) + "\"><span aria-hidden=\"true\">" + svgMarkup + "</span></a>";
			}
			const targetLabels = {
				ebay: "eBay",
				amazon: "Amazon",
				walmart: "Walmart",
				aliexpress: "AliExpress",
				temu: "Temu",
				alibaba: "Alibaba"
			};
			const searchButtons = (key === "ebay" ? CardCore.SEARCH_TARGETS : CardCore.SEARCH_TARGETS.filter((target) => target !== key)).map((target) => {
				return linkBtn(title ? CardCore.buildSearchUrl(target, title) : "#", SVG[target], "Search on " + targetLabels[target]);
			}).join("");
			function copyBtn(val) {
				return "<button type=\"button\" class=\"sb1c-copy-btn\" data-copy=\"" + escHtml(val) + "\" style=\"opacity:" + (val ? "1" : "0.3") + ";\" title=\"Copy\" aria-label=\"Copy value\">" + SVG.copy + "</button>";
			}
			function valueRow(label, value, className) {
				if (!value) return "";
				return "<div class=\"sb1c-row " + (className || "") + "\"><b>" + escHtml(label) + ":</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text\">" + escHtml(value) + "</span></span></div>";
			}
			const idRow = data.productId ? "<div class=\"sb1c-row\"><b>" + data.idLabel + ":</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text\">" + escHtml(data.productId) + "</span>" + copyBtn(data.productId) + "</span></div>" : "";
			let upcRow;
			if (data.upc && /^\d{6,14}$/.test(data.upc)) upcRow = "<div class=\"sb1c-row sb1c-upc-row\"><b>UPC:</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text sb1c-upc-val\">" + escHtml(data.upc) + "</span>" + copyBtn(data.upc) + "</span></div>";
			else upcRow = "<div class=\"sb1c-row sb1c-upc-row\"><b>UPC:</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text sb1c-upc-val\" style=\"font-style:italic;color:#888;\">loading…</span>" + copyBtn("") + "</span></div>";
			let qtyDisplay, qtyStyle;
			if (key === "amazon" && !data.stockQty) {
				qtyDisplay = "#";
				qtyStyle = "font-style:italic;color:#888;";
			} else {
				const stockText = data.stockQty || "–";
				qtyDisplay = stockText;
				qtyStyle = /out/i.test(stockText) ? "color:#d00;" : /stock|limited/i.test(stockText) ? "color:#007600;" : "";
			}
			const qtyRow = "<div class=\"sb1c-row\"><b>Qty:</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text sb1c-qty-val\" style=\"" + qtyStyle + "\">" + escHtml(qtyDisplay) + "</span></span></div>";
			const primeRow = data.primeOrShipping ? "<div class=\"sb1c-row\"><b>Prime:</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text\" style=\"color:#00558c;font-weight:600;\">✓</span></span></div>" : "";
			const brandRow = data.brand ? "<div class=\"sb1c-row sb1c-brand-row\"><b>Brand:</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text sb1c-brand-val\">" + escHtml(data.brand) + "</span></span></div>" : "<div class=\"sb1c-row sb1c-brand-row\" style=\"display:none;\"><b>Brand:</b><span class=\"sb1c-val-group\"><span class=\"sb1c-value-text sb1c-brand-val\"></span></span></div>";
			const ebayDetails = key === "ebay" && data._isDetailPage ? idRow + valueRow("Price", data.price) + valueRow("Condition", data.condition) + valueRow("Seller", data.seller) + valueRow("Brand", data.brand) : "";
			const standardDetails = key === "ebay" ? "" : idRow + upcRow + qtyRow + primeRow + brandRow;
			const details = ebayDetails || standardDetails;
			const actions = key === "ebay" ? "" : "<div class=\"sb1c-btn-row\"><button type=\"button\" class=\"sb1c-action-btn sb1c-upload\" title=\"List on eBay\">List Now</button><button type=\"button\" class=\"sb1c-action-btn sb1c-plus\" title=\"Add to Bulk\">+ Bulk</button></div>";
			return "<div class=\"sb1c-card\"><div class=\"sb1c-search-bar\" role=\"group\" aria-label=\"Search this product on other marketplaces\">" + searchButtons + "</div>" + (details ? "<div class=\"sb1c-details\">" + details + "</div>" : "") + actions + "<div class=\"sb1c-status\" role=\"status\" aria-live=\"polite\" style=\"display:none;\"></div><div class=\"sb1c-footer\" style=\"display:none;\"></div></div>";
		}
		function setStatus(wrapperEl, state, msg) {
			const status = wrapperEl.querySelector(".sb1c-status");
			if (!status) return;
			if (!state && !msg) {
				status.style.display = "none";
				status.innerHTML = "";
				return;
			}
			let icon = "";
			if (state === "loading") icon = SVG.spinner;
			else if (state === "success") icon = SVG.ok;
			else if (state === "error") icon = SVG.error;
			status.className = "sb1c-status sb1c-" + (state || "info");
			status.innerHTML = icon + escHtml(msg || "");
			status.style.display = "flex";
			status.style.alignItems = "center";
		}
		/** Sends a message to the background script; throws when it answers ok: false. */
		async function sendRuntimeMessage(message) {
			const response = await chrome.runtime.sendMessage(message);
			if (response && response.ok === false) throw new Error(response.error || "Extension background rejected request");
			return response;
		}
		/** "List Now": opens the side panel on a product page, or opens the product in a new tab. */
		async function handleUpload(wrapperEl, data) {
			const supplierKey = getSupplierKey();
			const config = supplierKey ? SUPPLIERS[supplierKey] : null;
			if (config && config.matchDetailPage && config.matchDetailPage()) {
				setStatus(wrapperEl, "loading", "Opening Sidebar…");
				try {
					chrome.storage.local.set({ autoScanOnly: true });
					await sendRuntimeMessage({ action: "OPEN_SIDE_PANEL" });
					setTimeout(() => {
						chrome.runtime.sendMessage({ action: "DOM_READY_AUTO_SCAN" });
					}, 100);
					setStatus(wrapperEl, "success", "Sidebar opened ✓");
				} catch (err) {
					setStatus(wrapperEl, "error", err?.message || "Failed to open sidebar");
				}
				setTimeout(() => setStatus(wrapperEl, "", ""), 3500);
			} else {
				setStatus(wrapperEl, "loading", "Navigating…");
				try {
					let targetUrl = data.url || "";
					if (targetUrl) targetUrl = targetUrl.includes("#") ? targetUrl.split("#")[0] + "#sellersuit_auto_list=true" : targetUrl + "#sellersuit_auto_list=true";
					const isAliExpress = supplierKey === "aliexpress";
					if (isAliExpress) {
						await sendRuntimeMessage({ action: "OPEN_SIDE_PANEL" });
						chrome.storage.local.set({ autoScanActive: true });
					} else await new Promise((resolve) => chrome.storage.local.set({ autoScanActive: true }, resolve));
					await sendRuntimeMessage({
						action: "AUTO_LIST_NEW_TAB",
						url: targetUrl,
						skipSidePanelOpen: isAliExpress
					});
					setStatus(wrapperEl, "success", "Opening product page ✓");
				} catch (err) {
					setStatus(wrapperEl, "error", err?.message || "Navigation failed");
				}
				setTimeout(() => setStatus(wrapperEl, "", ""), 3500);
			}
		}
		/** "+ Bulk": adds the product to the inbox the dashboard's Bulk Lister reads. */
		async function handleAddToBulk(wrapperEl, data) {
			setStatus(wrapperEl, "loading", "Adding…");
			try {
				const { bulkInbox } = await new Promise((resolve) => chrome.storage.local.get(["bulkInbox"], resolve));
				const inbox = Array.isArray(bulkInbox) ? bulkInbox : [];
				if (inbox.some((item) => item.url === data.url)) {
					setStatus(wrapperEl, "success", "Already in your Bulk Lister");
					setTimeout(() => setStatus(wrapperEl, "", ""), 2e3);
					return;
				}
				inbox.push({
					id: crypto.randomUUID(),
					url: data.url,
					title: data.title || null,
					image: data.image || null,
					supplier: data.supplier,
					addedAt: Date.now()
				});
				await new Promise((resolve) => chrome.storage.local.set({ bulkInbox: inbox }, resolve));
				setStatus(wrapperEl, "success", "Added to Bulk Lister ✓ (" + inbox.length + ")");
			} catch (e) {
				setStatus(wrapperEl, "error", "Failed to add");
			}
			setTimeout(() => setStatus(wrapperEl, "", ""), 2500);
		}
		function wireCard(wrapper, data) {
			wrapper.addEventListener("mousedown", function(event) {
				event.stopPropagation();
			}, true);
			wrapper.addEventListener("mouseup", function(event) {
				event.stopPropagation();
			}, true);
			wrapper.addEventListener("click", function(event) {
				event.stopPropagation();
				if (event.target.closest(".sb1c-upload")) {
					event.preventDefault();
					handleUpload(wrapper, data);
					return;
				}
				if (event.target.closest(".sb1c-plus")) {
					event.preventDefault();
					handleAddToBulk(wrapper, data);
					return;
				}
				const copyBtnEl = event.target.closest(".sb1c-copy-btn");
				if (copyBtnEl) {
					event.preventDefault();
					const text = copyBtnEl.dataset.copy || "";
					if (text) {
						navigator.clipboard.writeText(text).catch(() => {});
						const origHTML = copyBtnEl.innerHTML;
						copyBtnEl.innerHTML = SVG.ok;
						setTimeout(() => {
							copyBtnEl.innerHTML = origHTML;
						}, 1500);
					}
					return;
				}
				const link = event.target.closest("a.sb1c-link-a");
				if (link) {
					event.preventDefault();
					const href = link.getAttribute("href");
					if (href && href !== "#" && CardCore.isAllowedSearchUrl(href)) {
						const opened = window.open(href, "_blank", "noopener,noreferrer");
						if (opened) opened.opener = null;
					}
					return;
				}
			}, true);
		}
		const MARKER = "data-sb1-card";
		const DETAIL_MARKER = "data-sb1-detail-card";
		const DETAIL_INSTANCE = "data-sb1-detail-card-instance";
		function injectListingCardCSS() {
			if (getSupplierKey() === "ebay") return;
			if (!document.getElementById("sellersuit-listing-card-css")) {
				const cssLink = document.createElement("link");
				cssLink.id = "sellersuit-listing-card-css";
				cssLink.rel = "stylesheet";
				cssLink.href = chrome.runtime.getURL("ui/listing-card.css");
				document.head.appendChild(cssLink);
			}
		}
		function injectCard(container, config) {
			if (container.hasAttribute(MARKER)) return;
			container.setAttribute(MARKER, "1");
			const data = config.extract(container);
			if (!data.title && !data.productId) return;
			injectListingCardCSS();
			const wrapper = document.createElement("div");
			wrapper.className = "sb1c-wrapper sb1c-listing";
			wrapper.innerHTML = buildCardHTML(data);
			wireCard(wrapper, data);
			_injecting = true;
			try {
				config.insertCard(container, wrapper);
			} finally {
				_injecting = false;
			}
			if (data.supplier === "amazon") fetchAmazonQty(data.asin, wrapper);
			fetchProductPageData(data.url, data.asin, data.supplier, wrapper, data);
		}
		function scanPage(config) {
			const containers = config.findContainers();
			if (!containers || !containers.length) return;
			Array.from(containers).forEach((container) => injectCard(container, config));
		}
		function injectDetailCard(config) {
			const existing = document.querySelector(".sb1c-wrapper[data-sb1-detail-card-instance=\"1\"]");
			if (document.body.hasAttribute(DETAIL_MARKER) && existing) return;
			if (!existing) document.body.removeAttribute(DETAIL_MARKER);
			document.body.setAttribute(DETAIL_MARKER, "1");
			const data = config.extractFromDetailPage();
			if (!data.title && !data.productId) return;
			injectListingCardCSS();
			const wrapper = document.createElement("div");
			wrapper.className = "sb1c-wrapper";
			wrapper.setAttribute(DETAIL_INSTANCE, "1");
			wrapper.dataset.sb1Fingerprint = CardCore.productFingerprint(data);
			wrapper.innerHTML = buildCardHTML(data);
			wireCard(wrapper, data);
			config.insertCardOnDetailPage(wrapper);
			if (data.supplier === "aliexpress") document.getElementById("initial-list-button-container")?.remove();
			if (data.supplier === "amazon") fetchAmazonQty(data.asin, wrapper);
			if (!data.upc && data.supplier === "amazon") fetchProductPageData(data.url, data.asin, data.supplier, wrapper, data);
		}
		/** eBay swaps items without a page load; rebuilds the card only when the product changed. */
		function refreshEbayDetailCard(config) {
			const existing = document.querySelector(".sb1c-wrapper[data-sb1-detail-card-instance=\"1\"]");
			if (!existing) {
				document.body.removeAttribute(DETAIL_MARKER);
				injectDetailCard(config);
				return;
			}
			const data = config.extractFromDetailPage();
			if (!data.title && !data.productId) return;
			const fingerprint = CardCore.productFingerprint(data);
			if (existing.dataset.sb1Fingerprint === fingerprint) return;
			const replacement = document.createElement("div");
			replacement.className = "sb1c-wrapper";
			replacement.setAttribute(DETAIL_INSTANCE, "1");
			replacement.dataset.sb1Fingerprint = fingerprint;
			replacement.innerHTML = buildCardHTML(data);
			wireCard(replacement, data);
			existing.replaceWith(replacement);
		}
		let _injecting = false;
		let _observer = null;
		let _resultsRoot = null;
		const FETCH_CONCURRENCY = 3;
		let _fetchActive = 0;
		const _fetchQueue = [];
		let _fetchAbortCtrl = new AbortController();
		let lastUrl = "";
		function checkUrlAndInject(config) {
			const url = location.pathname + location.search;
			if (url !== lastUrl) {
				lastUrl = url;
				_fetchAbortCtrl.abort();
				_fetchAbortCtrl = new AbortController();
				_fetchQueue.length = 0;
				_fetchActive = 0;
				if (_observer) _observer.disconnect();
				document.body.removeAttribute(DETAIL_MARKER);
				document.querySelectorAll("[data-sb1-card]").forEach((el) => el.removeAttribute(MARKER));
				document.querySelectorAll(".sb1c-wrapper").forEach((el) => el.remove());
				if (_observer && _resultsRoot) _observer.observe(_resultsRoot, {
					childList: true,
					subtree: true
				});
			}
			if (config.matchListingPage()) scanPage(config);
			else if (config.matchDetailPage && config.extractFromDetailPage && config.insertCardOnDetailPage) {
				if (config.matchDetailPage()) if (config.marketplace === "ebay" && document.body.hasAttribute(DETAIL_MARKER)) refreshEbayDetailCard(config);
				else injectDetailCard(config);
			}
		}
		function init() {
			const supplierKey = getSupplierKey();
			if (!supplierKey) return;
			const config = SUPPLIERS[supplierKey];
			if (!config) return;
			setTimeout(() => checkUrlAndInject(config), 800);
			const debouncedCheck = debounce(() => checkUrlAndInject(config), 400);
			_observer = new MutationObserver(function(mutations) {
				if (_injecting) return;
				for (const mutation of mutations) if (mutation.addedNodes.length) {
					debouncedCheck();
					return;
				}
			});
			_resultsRoot = document.querySelector("ul.srp-results, div.s-main-slot, [data-testid=\"list-view-container\"], #srp-river-results") || document.body;
			_observer.observe(_resultsRoot, {
				childList: true,
				subtree: true
			});
			window.addEventListener("popstate", debouncedCheck);
			window.addEventListener("hashchange", debouncedCheck);
		}
		if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
		else init();
	})();
	//#endregion
})();

//# sourceMappingURL=amazon.bundle.js.map