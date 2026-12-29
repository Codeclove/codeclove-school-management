(function () {
	'use strict';

	var dialog = document.getElementById('ccsm-df-dialog');
	if (!dialog || typeof dialog.showModal !== 'function') {
		return;
	}

	var config;
	try {
		config = JSON.parse(dialog.getAttribute('data-config') || '{}');
	} catch (err) {
		return;
	}

	if (!config.productSlug || !config.ajaxUrl || !config.action || !config.nonce) {
		return;
	}

	var deactivateLink = document.querySelector(
		'tr[data-slug="' + config.productSlug + '"] .deactivate a'
	);
	if (!deactivateLink) {
		return;
	}

	var form = dialog.querySelector('[data-ccsm-df="form"]');
	var closeBtn = dialog.querySelector('[data-ccsm-df="close"]');
	var skipBtn = dialog.querySelector('[data-ccsm-df="skip"]');
	var submitBtn = dialog.querySelector('[data-ccsm-df="submit"]');
	var detailWrap = dialog.querySelector('[data-ccsm-df="detail-wrap"]');
	var commentEl = document.getElementById('ccsm-df-comment');
	var snoozeWrap = dialog.querySelector('[data-ccsm-df="snooze-wrap"]');
	var snoozeInput = form ? form.querySelector('input[name="ccsm_df_snooze"]') : null;
	var contactWrap = dialog.querySelector('[data-ccsm-df="contact-wrap"]');
	var consentToggle = dialog.querySelector('[data-ccsm-df="consent-toggle"]');
	var contactFields = dialog.querySelector('[data-ccsm-df="contact-fields"]');
	var emailInput = form ? form.querySelector('input[name="ccsm_df_contact_email"]') : null;
	var domainInput = form ? form.querySelector('input[name="ccsm_df_site_domain"]') : null;
	var statusEl = dialog.querySelector('[data-ccsm-df="status"]');

	if (!form || !submitBtn || !skipBtn) {
		return;
	}

	var redirectUrl = '';
	var selectedSubTopic = '';
	var submitting = false;
	var lastTrigger = null;

	var submitLabel = submitBtn ? submitBtn.textContent.trim() : '';
	var snoozeSubmitLabel = config.snoozeSubmitText || submitLabel;

	function syncSubmitLabel() {
		var selected = form.querySelector('input[name="ccsm_df_reason"]:checked');
		if (selected && selected.value === 'temporary' && snoozeInput && snoozeInput.checked) {
			submitBtn.textContent = snoozeSubmitLabel;
		} else {
			submitBtn.textContent = submitLabel;
		}
	}

	function resetChips() {
		selectedSubTopic = '';
		var chipGroups = dialog.querySelectorAll('.ccsm-df-chips');
		chipGroups.forEach(function (group) {
			group.hidden = true;
		});
		var chips = dialog.querySelectorAll('.ccsm-df-chip');
		chips.forEach(function (chip) {
			chip.setAttribute('aria-pressed', 'false');
		});
		var helpLinks = dialog.querySelectorAll('.ccsm-df-help');
		helpLinks.forEach(function (el) {
			el.hidden = true;
		});
	}

	function closeDialog() {
		if (submitting) {
			return;
		}
		if (dialog.open) {
			dialog.close();
		}
		redirectUrl = '';
		if (lastTrigger && typeof lastTrigger.focus === 'function') {
			lastTrigger.focus();
		}
	}

	function toSafeRedirectUrl(href) {
		if (!href) {
			return '';
		}
		try {
			var parsed = new URL(href, window.location.href);
			if (
				(parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
				parsed.origin === window.location.origin
			) {
				return parsed.href;
			}
		} catch (err) {
			return '';
		}
		return '';
	}

	function redirectNow() {
		var safeUrl = toSafeRedirectUrl(redirectUrl);
		if (safeUrl) {
			window.location.href = safeUrl;
		}
	}

	deactivateLink.addEventListener('click', function (e) {
		e.preventDefault();
		lastTrigger = deactivateLink;
		redirectUrl = deactivateLink.href;
		if (!dialog.open) {
			dialog.showModal();
		}
	});

	if (closeBtn) {
		closeBtn.addEventListener('click', closeDialog);
	}

	dialog.addEventListener('cancel', function (e) {
		e.preventDefault();
		closeDialog();
	});

	// Bounds-checked backdrop click so clicks inside dialog padding or native dropdowns never dismiss.
	dialog.addEventListener('click', function (e) {
		if (e.target !== dialog || submitting) {
			return;
		}
		var rect = dialog.getBoundingClientRect();
		var inside =
			e.clientX >= rect.left &&
			e.clientX <= rect.right &&
			e.clientY >= rect.top &&
			e.clientY <= rect.bottom;
		if (!inside) {
			closeDialog();
		}
	});

	form.addEventListener('click', function (e) {
		var chip = e.target.closest('.ccsm-df-chip');
		if (!chip) {
			return;
		}
		var key = chip.getAttribute('data-sub-topic') || '';
		var group = chip.parentElement;
		var isSame = selectedSubTopic === key;
		if (group) {
			group.querySelectorAll('.ccsm-df-chip').forEach(function (btn) {
				btn.setAttribute('aria-pressed', 'false');
			});
		}
		if (isSame) {
			selectedSubTopic = '';
		} else {
			selectedSubTopic = key;
			chip.setAttribute('aria-pressed', 'true');
		}
	});

	form.addEventListener('change', function (e) {
		if (e.target === consentToggle && contactFields) {
			contactFields.hidden = !consentToggle.checked;
			return;
		}

		if (e.target === snoozeInput) {
			syncSubmitLabel();
			return;
		}

		if (e.target.name !== 'ccsm_df_reason') {
			return;
		}

		var reason = e.target.value;
		var meta =
			config.reasons && Object.prototype.hasOwnProperty.call(config.reasons, reason)
				? config.reasons[reason]
				: null;
		if (!meta) {
			return;
		}

		submitBtn.disabled = false;
		resetChips();

		var activeChips = dialog.querySelector('[data-chips-for="' + reason + '"]');
		if (activeChips) {
			activeChips.hidden = false;
		}
		var activeHelp = dialog.querySelector('[data-help-for="' + reason + '"]');
		if (activeHelp) {
			activeHelp.hidden = false;
		}

		if (reason === 'temporary') {
			if (snoozeWrap) {
				snoozeWrap.hidden = false;
			}
			if (detailWrap) {
				detailWrap.hidden = true;
			}
			if (contactWrap) {
				contactWrap.hidden = true;
			}
			if (consentToggle) {
				consentToggle.checked = false;
			}
			if (contactFields) {
				contactFields.hidden = true;
			}
		} else {
			if (snoozeWrap) {
				snoozeWrap.hidden = true;
			}
			if (snoozeInput) {
				snoozeInput.checked = false;
			}
			if (detailWrap && commentEl) {
				detailWrap.hidden = false;
				commentEl.placeholder =
					config.placeholders && Object.prototype.hasOwnProperty.call(config.placeholders, reason)
						? config.placeholders[reason]
						: '';
			}
			if (contactWrap) {
				contactWrap.hidden = !meta.allows_contact;
			}
		}

		syncSubmitLabel();
	});

	skipBtn.addEventListener('click', function () {
		if (submitting) {
			return;
		}
		redirectNow();
	});

	form.addEventListener('submit', function (e) {
		e.preventDefault();
		if (submitting || !redirectUrl) {
			return;
		}

		var selected = form.querySelector('input[name="ccsm_df_reason"]:checked');
		if (!selected) {
			return;
		}

		submitting = true;
		submitBtn.disabled = true;
		skipBtn.disabled = true;
		if (closeBtn) {
			closeBtn.disabled = true;
		}

		var label = config.submittingText || submitLabel;
		submitBtn.textContent = label;
		if (statusEl) {
			statusEl.textContent = label;
		}

		var data = new URLSearchParams();
		data.append('action', config.action);
		data.append('nonce', config.nonce);
		data.append('reason', selected.value);

		if (selectedSubTopic) {
			data.append('sub_topic', selectedSubTopic);
		}
		if (selected.value === 'temporary' && snoozeInput && snoozeInput.checked) {
			data.append('snooze', '1');
		}
		if (selected.value !== 'temporary' && commentEl && commentEl.value.trim()) {
			data.append('comment', commentEl.value.trim().slice(0, config.maxComment || 1000));
		}
		if (selected.value !== 'temporary' && consentToggle && consentToggle.checked) {
			data.append('consent_contact', '1');
			if (emailInput && emailInput.value.trim()) {
				data.append('contact_email', emailInput.value.trim());
			}
			if (domainInput && domainInput.value.trim()) {
				data.append('site_domain', domainInput.value.trim());
			}
		}

		var finished = false;
		function finish() {
			if (!finished) {
				finished = true;
				redirectNow();
			}
		}

		var timer = setTimeout(finish, config.timeoutMs || 1500);

		fetch(config.ajaxUrl, {
			method: 'POST',
			body: data,
			keepalive: true,
			credentials: 'same-origin',
		})
			.catch(function () {
				// Never block deactivation on network errors.
			})
			.finally(function () {
				clearTimeout(timer);
				finish();
			});
	});
})();
