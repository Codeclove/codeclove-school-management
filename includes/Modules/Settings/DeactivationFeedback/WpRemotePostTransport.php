<?php
/**
 * WordPress HTTP transport adapter for deactivation feedback.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Dispatches payloads server-side via wp_safe_remote_post() so admin IPs stay off edge logs.
 */
final class WpRemotePostTransport implements AnalyticsTransportPort {

	/**
	 * Sends the payload using a non-blocking 2s-timeout HTTPS POST.
	 *
	 * @param string               $url     Destination HTTPS URL.
	 * @param array<string, mixed> $payload Strict contract payload.
	 */
	public function send( string $url, array $payload ): void {
		$body = wp_json_encode( $payload, JSON_UNESCAPED_UNICODE );
		if ( false === $body ) {
			return;
		}

		$version = defined( 'CODECLOVE_VERSION' ) ? (string) CODECLOVE_VERSION : '1.0.0';

		wp_safe_remote_post(
			$url,
			[
				// Override WP core default User-Agent so home_url()/site_url() never leaves the server.
				'user-agent'  => 'CodeClove-School-Management/' . $version,
				'headers'     => [
					'Content-Type' => 'application/json',
				],
				'body'        => $body,
				'timeout'     => 2,
				'blocking'    => false,
				'redirection' => 0,
				'sslverify'   => true,
			]
		);
	}
}
