<?php
/**
 * Install ID generator port.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Generates pseudonymous random per-install UUIDv4 identifiers.
 */
interface IdGeneratorPort {

	/**
	 * Returns a UUIDv4 string.
	 */
	public function uuidV4(): string;
}
