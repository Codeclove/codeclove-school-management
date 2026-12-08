<?php
/**
 * Presets service.
 *
 * Handles loading education system configuration presets from JSON files
 * and merging them into the active settings.
 *
 * @package CodeClove\Modules\Settings
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class PresetsService
 */
final class PresetsService {

	/**
	 * Detects the most appropriate preset code based on site locale and timezone.
	 *
	 * @return string Preset code ('IN', 'GB', or 'US').
	 */
	public static function detect_default_preset(): string {
		$locale   = function_exists( 'determine_locale' ) ? determine_locale() : get_locale();
		$timezone = function_exists( 'wp_timezone_string' ) ? wp_timezone_string() : '';

		if ( 'hi_IN' === $locale || 'en_IN' === $locale || str_contains( $timezone, 'Kolkata' ) || str_contains( $timezone, 'Calcutta' ) ) {
			return 'IN';
		}

		if ( 'en_GB' === $locale || str_contains( $timezone, 'London' ) ) {
			return 'GB';
		}

		return 'US';
	}

	/**
	 * Returns the human-readable structural name for a preset code.
	 *
	 * @param string $code Preset code ('IN', 'GB', or 'US').
	 * @return string Structural academic model name.
	 */
	public static function get_preset_name( string $code ): string {
		return match ( strtoupper( sanitize_key( $code ) ) ) {
			'IN'    => 'Class & Section (Standard)',
			'GB'    => 'Year & Form (British / Commonwealth)',
			default => 'Grade & Section (K-12)',
		};
	}

	/**
	 * Normalizes a stored preset name to the new structural name,
	 * migrating legacy country names ('India', 'United States', etc.).
	 *
	 * @param string|null $stored_name Value stored in settings.
	 * @param string      $preset_code Active preset code.
	 * @return string Normalized structural model name.
	 */
	public static function normalize_preset_name( ?string $stored_name, string $preset_code ): string {
		$legacy_country_names = [ 'India', 'United States', 'United Kingdom', 'IN', 'US', 'GB' ];

		if ( empty( $stored_name ) || in_array( $stored_name, $legacy_country_names, true ) ) {
			return self::get_preset_name( $preset_code );
		}

		return $stored_name;
	}

	/**
	 * Returns the list of supported presets.
	 *
	 * @return array
	 */
	public function get_presets(): array {
		return [
			[
				'code' => 'IN',
				'name' => 'Class & Section (Standard)',
			],
			[
				'code' => 'US',
				'name' => 'Grade & Section (K-12)',
			],
			[
				'code' => 'GB',
				'name' => 'Year & Form (British / Commonwealth)',
			],
		];
	}

	/**
	 * Loads and returns raw preset data for a given preset code.
	 *
	 * @param string $code Preset code (IN, US, GB).
	 * @return array|null Preset data or null if not found.
	 */
	public function get_preset_data( string $code ): ?array {
		$code = strtoupper( sanitize_key( $code ) );
		$dir  = defined( 'CODECLOVE_DIR' ) ? CODECLOVE_DIR : dirname( __DIR__, 2 ) . '/';
		$file = $dir . "includes/Presets/{$code}.json";

		if ( ! file_exists( $file ) ) {
			return null;
		}

		$content = file_get_contents( $file );
		if ( ! $content ) {
			return null;
		}

		$data = json_decode( $content, true );
		if ( ! is_array( $data ) ) {
			return null;
		}

		return $data;
	}

	/**
	 * Applies a preset to the active settings database.
	 *
	 * @param string             $code            Preset code to apply.
	 * @param string             $mode            Mode: 'replace_defaults', 'missing_only', or 'preview'.
	 * @param SettingsRepository $repository      Active settings repository.
	 * @param bool               $preserve_locale Keep site timezone/date/time/week_start/language unchanged.
	 * @return array{success: bool, data: array} Result envelope.
	 */
	public function apply_preset( string $code, string $mode, SettingsRepository $repository, bool $preserve_locale = false ): array {
		$preset_data = $this->get_preset_data( $code );

		if ( ! $preset_data ) {
			return [
				'success' => false,
				'data'    => [ 'message' => 'Preset not found.' ],
			];
		}

		$current_settings = $repository->get_settings();

		// For 'preview', just return what would change.
		if ( 'preview' === $mode ) {
			return [
				'success' => true,
				'data'    => [
					'current' => [
						'education_system' => $current_settings['education_system'],
						'labels'           => $current_settings['labels'],
						'localization'     => $current_settings['localization'],
						'identifiers'      => $current_settings['identifiers'] ?? [],
					],
					'preset'  => [
						'education_system' => array_merge(
							$current_settings['education_system'],
							$preset_data['education_system'],
							[
								'preset'         => $preset_data['code'],
								'preset_name'    => $preset_data['name'],
								'preset_version' => $preset_data['version'],
								'customized'     => false,
							]
						),
						'labels'           => array_merge( $current_settings['labels'], $preset_data['labels'] ),
						'localization'     => array_merge( $current_settings['localization'], $preset_data['localization'] ),
						'identifiers'      => array_merge( $current_settings['identifiers'] ?? [], $preset_data['identifiers'] ?? [] ),
					],
				],
			];
		}

		$preserved_locale_keys = [ 'language', 'date_format', 'time_format', 'week_start_day', 'timezone', 'rtl' ];

		// Apply preset values.
		if ( 'replace_defaults' === $mode ) {
			// Replace mode: overwrite education_system, labels, and localization values from the preset.
			$current_settings['education_system']['preset']                    = $preset_data['code'];
			$current_settings['education_system']['preset_name']               = $preset_data['name'];
			$current_settings['education_system']['preset_version']            = $preset_data['version'];
			$current_settings['education_system']['customized']                = false;
			$current_settings['education_system']['academic_year_start_month'] = $preset_data['education_system']['academic_year_start_month'] ?? 1;
			$current_settings['education_system']['academic_year_end_month']   = $preset_data['education_system']['academic_year_end_month'] ?? 12;
			$current_settings['education_system']['default_number_terms']      = $preset_data['education_system']['default_number_terms'] ?? 3;
			$current_settings['education_system']['grading_default']           = $preset_data['education_system']['grading_default'] ?? 'marks_percentage';

			// Merge labels: preset labels replace current labels.
			foreach ( $preset_data['labels'] as $label_key => $values ) {
				$current_settings['labels'][ $label_key ] = $values;
			}

			// Merge localization: optionally preserve site locale/timezone/date formats during setup.
			foreach ( $preset_data['localization'] as $loc_key => $val ) {
				if ( $preserve_locale && in_array( $loc_key, $preserved_locale_keys, true ) ) {
					continue;
				}
				$current_settings['localization'][ $loc_key ] = $val;
			}

			// Merge identifiers: preset identifiers replace current identifiers.
			if ( isset( $preset_data['identifiers'] ) && is_array( $preset_data['identifiers'] ) ) {
				foreach ( $preset_data['identifiers'] as $id_key => $values ) {
					$current_settings['identifiers'][ $id_key ] = $values;
				}
			}

			$current_settings['education_system']['default_academic_units']  = $preset_data['education_system']['default_academic_units'] ?? [];
			$current_settings['education_system']['default_groups_per_unit'] = $preset_data['education_system']['default_groups_per_unit'] ?? [];
		} elseif ( 'missing_only' === $mode ) {
			// Missing mode: only apply preset fields if currently null or default.
			$defaults = $repository->get_defaults();

			$current_settings['education_system']['preset']         = $preset_data['code'];
			$current_settings['education_system']['preset_name']    = $preset_data['name'];
			$current_settings['education_system']['preset_version'] = $preset_data['version'];

			foreach ( $preset_data['education_system'] as $key => $value ) {
				if (
					array_key_exists( $key, $defaults['education_system'] )
					&& $current_settings['education_system'][ $key ] === $defaults['education_system'][ $key ]
				) {
					$current_settings['education_system'][ $key ] = $value;
				}
			}

			foreach ( $preset_data['labels'] as $label_key => $values ) {
				// If current labels match default system labels, override them with the preset labels.
				if ( isset( $current_settings['labels'][ $label_key ] ) && $current_settings['labels'][ $label_key ] === $defaults['labels'][ $label_key ] ) {
					$current_settings['labels'][ $label_key ] = $values;
				}
			}

			foreach ( $preset_data['localization'] as $loc_key => $val ) {
				if ( $preserve_locale && in_array( $loc_key, $preserved_locale_keys, true ) ) {
					continue;
				}
				if (
					array_key_exists( $loc_key, $defaults['localization'] )
					&& $current_settings['localization'][ $loc_key ] === $defaults['localization'][ $loc_key ]
				) {
					$current_settings['localization'][ $loc_key ] = $val;
				}
			}

			foreach ( $preset_data['identifiers'] as $id_key => $values ) {
				if ( isset( $current_settings['identifiers'][ $id_key ] ) && $current_settings['identifiers'][ $id_key ] === $defaults['identifiers'][ $id_key ] ) {
					$current_settings['identifiers'][ $id_key ] = $values;
				}
			}

			// ponytail: was has_preserved_customizations() — a private method that
			// duplicated detect_customizations() on SettingsRepository. Delegated.
			$current_settings['education_system']['customized'] =
				( new SettingsRepository() )->detect_customizations_for( $current_settings );
		}

		$saved = $repository->update_settings( $current_settings, ! $preserve_locale );

		return [
			'success' => true,
			'data'    => $saved,
		];
	}

}
