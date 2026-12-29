<?php
/**
 * Read-only product context port.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Reads product telemetry context with zero write side effects.
 */
interface ProductContextPort {

	/**
	 * Returns non-PII product/environment context matching contract.json.
	 *
	 * @return array{
	 *   edition: string,
	 *   plugin_version: string,
	 *   db_version: string|null,
	 *   install_age_bucket: string,
	 *   onboarding_status: string,
	 *   demo_data_loaded: int,
	 *   scale_bucket: string,
	 *   preset_code: string,
	 *   preset_customized: int,
	 *   wp_version: string|null,
	 *   php_minor: string,
	 *   site_lang: string|null,
	 *   is_rtl: int,
	 *   is_multisite: int,
	 *   context_ext: array<string, string|int|bool>
	 * }
	 */
	public function readContext(): array;
}
