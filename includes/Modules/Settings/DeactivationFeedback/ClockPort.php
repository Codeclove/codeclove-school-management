<?php
/**
 * Clock port for deterministic age and snooze calculations.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Provides the current Unix timestamp in seconds.
 */
interface ClockPort {

	/**
	 * Current UTC Unix timestamp.
	 */
	public function now(): int;
}
