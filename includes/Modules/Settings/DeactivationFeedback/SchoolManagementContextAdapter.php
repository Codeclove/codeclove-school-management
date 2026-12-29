<?php
/**
 * Read-only School Management product context adapter.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

use CodeClove\Database\Schema;
use CodeClove\Modules\Settings\DemoDataService;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Collects non-PII School Management metrics without mutating options.
 */
final class SchoolManagementContextAdapter implements ProductContextPort {

	private const ALLOWED_ONBOARDING = [ 'pending', 'completed', 'skipped', 'unknown' ];
	private const ALLOWED_PRESETS    = [ 'IN', 'US', 'GB' ];

	/**
	 * Constructor.
	 *
	 * @param ClockPort $clock Clock used to bucket install age.
	 */
	public function __construct( private readonly ClockPort $clock ) {}

	/**
	 * Reads current non-PII product context.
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
	public function readContext(): array {
		$settings = get_option( 'codeclove_settings', [] );
		$settings = is_array( $settings ) ? $settings : [];

		$demo_loaded = ! empty( get_option( DemoDataService::OPTION_IMPORTED ) ) ? 1 : 0;

		$raw_onboarding    = (string) ( $settings['onboarding']['status'] ?? 'unknown' );
		$onboarding_status = in_array( $raw_onboarding, self::ALLOWED_ONBOARDING, true ) ? $raw_onboarding : 'unknown';

		$raw_preset  = $settings['education_system']['preset'] ?? null;
		$preset_code = ( is_string( $raw_preset ) && in_array( strtoupper( $raw_preset ), self::ALLOWED_PRESETS, true ) )
			? strtoupper( $raw_preset )
			: 'CUSTOM';

		$preset_customized = ! empty( $settings['education_system']['customized'] ) ? 1 : 0;

		$plugin_version = defined( 'CODECLOVE_VERSION' ) ? (string) CODECLOVE_VERSION : '1.0.0';
		if ( ! preg_match( '/^[0-9A-Za-z._+-]{1,32}$/', $plugin_version ) ) {
			$plugin_version = '1.0.0';
		}

		$db_version = defined( 'CODECLOVE_DB_VERSION' ) ? (string) CODECLOVE_DB_VERSION : null;
		if ( null !== $db_version && ! preg_match( '/^[0-9A-Za-z._+-]{1,32}$/', $db_version ) ) {
			$db_version = null;
		}

		$wp_version = (string) get_bloginfo( 'version' );
		$wp_version = ( '' !== $wp_version && preg_match( '/^[0-9A-Za-z.-]{1,24}$/', $wp_version ) ) ? $wp_version : null;

		$site_lang = (string) get_locale();
		$site_lang = ( '' !== $site_lang && preg_match( '/^[A-Za-z0-9_-]{1,24}$/', $site_lang ) ) ? $site_lang : null;

		return [
			'edition'            => 'free',
			'plugin_version'     => $plugin_version,
			'db_version'         => $db_version,
			'install_age_bucket' => $this->readInstallAgeBucket(),
			'onboarding_status'  => $onboarding_status,
			'demo_data_loaded'   => $demo_loaded,
			'scale_bucket'       => 1 === $demo_loaded ? 'demo' : $this->readStudentScaleBucket(),
			'preset_code'        => $preset_code,
			'preset_customized'  => $preset_customized,
			'wp_version'         => $wp_version,
			'php_minor'          => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
			'site_lang'          => $site_lang,
			'is_rtl'             => ( function_exists( 'is_rtl' ) && is_rtl() ) ? 1 : 0,
			'is_multisite'       => is_multisite() ? 1 : 0,
			'context_ext'        => [],
		];
	}

	/**
	 * Reads codeclove_installed_at strictly read-only (never calls ensure_installed_at()).
	 */
	private function readInstallAgeBucket(): string {
		$installed_at = get_option( 'codeclove_installed_at', false );
		if ( false === $installed_at || ! is_numeric( $installed_at ) || (int) $installed_at <= 0 ) {
			return 'unknown';
		}

		$age_seconds = max( 0, $this->clock->now() - (int) $installed_at );
		$day         = 86400;

		if ( $age_seconds < $day ) {
			return 'same_day';
		}
		if ( $age_seconds <= 7 * $day ) {
			return '1_7d';
		}
		if ( $age_seconds <= 30 * $day ) {
			return '8_30d';
		}
		if ( $age_seconds <= 90 * $day ) {
			return '31_90d';
		}
		return '90d_plus';
	}

	/**
	 * Buckets active (non-deleted) student count without exposing raw figures.
	 */
	private function readStudentScaleBucket(): string {
		if ( ! class_exists( Schema::class ) ) {
			return 'unknown';
		}

		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) ) {
			return 'unknown';
		}

		$table = Schema::students();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Check table existence before counting students.
		$exists = (string) $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) );
		if ( $exists !== $table ) {
			return 'unknown';
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Read-only aggregate bucket for voluntary survey.
		$count = $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE deleted_at IS NULL', $table ) );
		if ( null === $count ) {
			return 'unknown';
		}

		$n = max( 0, (int) $count );
		if ( 0 === $n ) {
			return '0';
		}
		if ( $n <= 10 ) {
			return '1_10';
		}
		if ( $n <= 50 ) {
			return '11_50';
		}
		if ( $n <= 250 ) {
			return '51_250';
		}
		return '251_plus';
	}
}
