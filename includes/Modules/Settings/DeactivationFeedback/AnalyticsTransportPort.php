<?php
/**
 * Outbound transport port for deactivation feedback payloads.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Sends a validated deactivation payload to the analytics endpoint.
 */
interface AnalyticsTransportPort {

	/**
	 * Dispatches a JSON payload to the target URL.
	 *
	 * @param string               $url     Destination HTTPS URL.
	 * @param array<string, mixed> $payload Strict contract payload.
	 */
	public function send( string $url, array $payload ): void;
}
