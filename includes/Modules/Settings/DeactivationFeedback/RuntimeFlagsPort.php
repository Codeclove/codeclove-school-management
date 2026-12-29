<?php
/**
 * Runtime flags port for environment and edition checks.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes runtime flags without touching global constants or WP functions directly inside core logic.
 */
interface RuntimeFlagsPort {

	/**
	 * Whether running under WP-CLI.
	 */
	public function isWpCli(): bool;

	/**
	 * Whether the Pro edition is active.
	 */
	public function isPro(): bool;

	/**
	 * WordPress environment type (local, development, staging, production).
	 */
	public function environmentType(): string;

	/**
	 * Site home URL used strictly for local environment classification (never transmitted).
	 */
	public function homeUrl(): string;
}
