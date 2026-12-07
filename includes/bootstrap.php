<?php
/**
 * Main plugin bootstrap file.
 *
 * Defines shared constants, registers the autoloader, and initializes
 * the CodeClove core singleton.
 *
 * @package CodeClove
 */

declare( strict_types=1 );

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// ─── Shared Plugin Constants ──────────────────────────────────────────────────

$codeclove_file = defined( 'CODECLOVE_FILE' ) ? CODECLOVE_FILE : dirname( __DIR__ ) . '/codeclove-school-management.php';

if ( ! defined( 'CODECLOVE_FILE' ) ) {
	define( 'CODECLOVE_FILE', $codeclove_file );
}

if ( ! defined( 'CODECLOVE_DIR' ) ) {
	define( 'CODECLOVE_DIR', plugin_dir_path( CODECLOVE_FILE ) );
}
if ( ! defined( 'CODECLOVE_PLUGIN_DIR' ) ) {
	define( 'CODECLOVE_PLUGIN_DIR', CODECLOVE_DIR );
}
if ( ! defined( 'CODECLOVE_URL' ) ) {
	define( 'CODECLOVE_URL', plugin_dir_url( CODECLOVE_FILE ) );
}
if ( ! defined( 'CODECLOVE_BASENAME' ) ) {
	define( 'CODECLOVE_BASENAME', plugin_basename( CODECLOVE_FILE ) );
}

if ( ! defined( 'CODECLOVE_DEV_TOOLS' ) ) {
	define( 'CODECLOVE_DEV_TOOLS', false );
}

// ─── Autoloader ──────────────────────────────────────────────────────────────

if ( file_exists( CODECLOVE_DIR . 'vendor/autoload.php' ) ) {
	require_once CODECLOVE_DIR . 'vendor/autoload.php';
} else {
	// PSR-4 autoloader fallback for environments without Composer vendor directory.
	spl_autoload_register( static function( string $class ): void {
		$prefix   = 'CodeClove\\';
		$base_dir = CODECLOVE_DIR . 'includes/';

		$len = strlen( $prefix );
		if ( strncmp( $prefix, $class, $len ) !== 0 ) {
			return;
		}

		$relative_class = substr( $class, $len );
		$file           = $base_dir . str_replace( '\\', '/', $relative_class ) . '.php';

		if ( file_exists( $file ) ) {
			require_once $file;
		}
	} );
}

// ─── Bootstrap ───────────────────────────────────────────────────────────────

use CodeClove\Core\Plugin;

if ( ! function_exists( 'codeclove' ) ) {
	/**
	 * Returns the singleton plugin instance.
	 *
	 * @return Plugin
	 */
	function codeclove(): Plugin {
		return Plugin::get_instance();
	}
}

// Activation / deactivation hooks.
register_activation_hook( CODECLOVE_FILE, [ codeclove(), 'activate' ] );
register_deactivation_hook( CODECLOVE_FILE, [ codeclove(), 'deactivate' ] );

$pro_bootstrap = CODECLOVE_PLUGIN_DIR . 'pro/bootstrap.php';
if ( ! file_exists( $pro_bootstrap ) ) {
	$pro_bootstrap = dirname( __DIR__ ) . '/pro/bootstrap.php';
}
if ( file_exists( $pro_bootstrap ) ) {
	require_once $pro_bootstrap;
}

// Kick everything off.
codeclove()->run();

// Register WP-CLI commands if active.
if ( defined( 'WP_CLI' ) && WP_CLI ) {
	do_action( 'codeclove_cli_init' );
}

// ─── Global Helper ───────────────────────────────────────────────────────────

if ( ! function_exists( 'codeclove_user_can' ) ) {
	/**
	 * Global helper for CodeClove RBAC checks.
	 *
	 * Equivalent to WP's current_user_can() but for CodeClove permissions.
	 * WordPress administrators always return true.
	 *
	 * Usage:
	 *   if ( codeclove_user_can( get_current_user_id(), 'students.view' ) ) { ... }
	 *
	 * @param int    $user_id        WordPress user ID.
	 * @param string $permission_key Dot-notation permission key.
	 */
	function codeclove_user_can( int $user_id, string $permission_key ): bool {
		if ( user_can( $user_id, 'manage_options' ) ) {
			return true;
		}

		if ( class_exists( '\CodeClove\Core\Permissions' ) ) {
			return \CodeClove\Core\Permissions::check( $user_id, $permission_key );
		}

		return false;
	}
}

if ( ! function_exists( 'codeclove_get_page_url' ) ) {
	/**
	 * Resolves the public URL for a CodeClove shortcode page key.
	 *
	 * Resolution priority:
	 * 1. `codeclove_page_url` (and `codeclove_portal_url` for 'portal') filters
	 * 2. Configured published page ID in `codeclove_settings['pages'][$key]`
	 * 3. Published page matching `_codeclove_shortcode_key` postmeta or exact shortcode tag
	 * 4. Published fallback slug (e.g. 'student-portal', 'portal' for portal)
	 *
	 * @param string $key Shortcode page key ('portal', 'inquiry_form', etc.).
	 * @return string Live permalink, or empty string if unavailable.
	 */
	function codeclove_get_page_url( string $key ): string {
		$key = sanitize_key( $key );
		if ( 'portal' === $key ) {
			$custom_portal = apply_filters( 'codeclove_portal_url', null );
			if ( ! empty( $custom_portal ) ) {
				return (string) $custom_portal;
			}
		}

		$custom = apply_filters( 'codeclove_page_url', null, $key );
		if ( ! empty( $custom ) ) {
			return (string) $custom;
		}

		$settings      = get_option( 'codeclove_settings', [] );
		$configured_id = is_array( $settings ) ? (int) ( $settings['pages'][ $key ] ?? 0 ) : 0;
		if ( $configured_id > 0 ) {
			$post = get_post( $configured_id );
			if ( $post instanceof \WP_Post && 'page' === $post->post_type ) {
				if ( 'publish' !== $post->post_status ) {
					return '';
				}
				$permalink = get_permalink( $post->ID );
				if ( ! empty( $permalink ) ) {
					return $permalink;
				}
			}
		}

		if ( class_exists( '\CodeClove\Modules\Settings\ShortcodePagesService' ) ) {
			$definitions = \CodeClove\Modules\Settings\ShortcodePagesService::get_definitions();
			$def         = $definitions[ $key ] ?? null;
			if ( is_array( $def ) ) {
				$matched = \CodeClove\Modules\Settings\ShortcodePagesService::find_matching_page( $key, $def['shortcode'], false, true );
				if ( $matched instanceof \WP_Post ) {
					$permalink = get_permalink( $matched->ID );
					if ( ! empty( $permalink ) ) {
						return $permalink;
					}
				}

				$slugs = 'portal' === $key ? [ 'student-portal', 'portal' ] : [ $def['default_slug'] ];
				foreach ( $slugs as $slug ) {
					$page = get_page_by_path( $slug );
					if ( $page && 'publish' === $page->post_status ) {
						$permalink = get_permalink( $page->ID );
						if ( ! empty( $permalink ) ) {
							return $permalink;
						}
					}
				}
			}
		}

		return '';
	}
}

if ( ! function_exists( 'codeclove_get_portal_url' ) ) {
	/**
	 * Resolves the public URL for the CodeClove Student & Parent Portal.
	 *
	 * @return string Portal URL.
	 */
	function codeclove_get_portal_url(): string {
		$url = codeclove_get_page_url( 'portal' );
		if ( '' !== $url ) {
			return $url;
		}

		return home_url( '/student-portal/' );
	}
}

if ( ! function_exists( 'codeclove_is_demo' ) ) {
	/**
	 * Returns whether the current environment is running in official demo showcase mode.
	 */
	function codeclove_is_demo(): bool {
		return ( defined( 'CLOVE_DEMO_VERSION' ) && 'demo.codeclove.com' === (string) wp_parse_url( home_url(), PHP_URL_HOST ) )
			|| ( defined( 'CODECLOVE_IS_DEMO' ) && CODECLOVE_IS_DEMO );
	}
}

if ( ! function_exists( 'codeclove_is_paid' ) ) {
	/**
	 * Returns whether the current installation is running with an active, verified commercial license.
	 * Returns false for free editions and demo sandbox environments.
	 */
	function codeclove_is_paid(): bool {
		if ( codeclove_is_demo() ) {
			return false;
		}
		return false;
	}
}

if ( ! function_exists( 'codeclove_get_currency_symbol' ) ) {
	/**
	 * Resolves the display symbol for any 3-letter currency code.
	 */
	function codeclove_get_currency_symbol( string $currency_code ): string {
		// ponytail: static lookup table initialized once per request — zero allocation on repeat calls
		static $symbols = null;
		if ( null === $symbols ) {
			$symbols = [
				'AED' => 'د.إ', 'AFN' => '؋', 'ALL' => 'L', 'AMD' => '֏', 'ANG' => 'ƒ',
				'AOA' => 'Kz', 'ARS' => '$', 'AUD' => '$', 'AWG' => 'Afl.', 'AZN' => '₼',
				'BAM' => 'KM', 'BBD' => 'Bds$', 'BDT' => '৳', 'BGN' => 'лв', 'BHD' => 'BD',
				'BIF' => 'FBu', 'BMD' => 'BD$', 'BND' => 'B$', 'BOB' => 'Bs.', 'BRL' => 'R$',
				'BSD' => 'B$', 'BTN' => 'Nu.', 'BWP' => 'P', 'BYN' => 'Br', 'BZD' => 'BZ$',
				'CAD' => '$', 'CDF' => 'FC', 'CHF' => 'CHF', 'CLP' => '$', 'CNY' => '¥',
				'COP' => '$', 'CRC' => '₡', 'CUP' => '$', 'CVE' => 'Esc', 'CZK' => 'Kč',
				'DJF' => 'Fdj', 'DKK' => 'kr', 'DOP' => 'RD$', 'DZD' => 'DA', 'EGP' => 'E£',
				'ERN' => 'Nfk', 'ETB' => 'Br', 'EUR' => '€', 'FJD' => '$', 'FKP' => '£',
				'GBP' => '£', 'GEL' => '₾', 'GHS' => 'GH₵', 'GIP' => '£', 'GMD' => 'D',
				'GNF' => 'FG', 'GTQ' => 'Q', 'GYD' => '$', 'HKD' => 'HK$', 'HNL' => 'L',
				'HRK' => 'kn', 'HTG' => 'G', 'HUF' => 'Ft', 'IDR' => 'Rp', 'ILS' => '₪',
				'INR' => '₹', 'IQD' => 'IQD', 'IRR' => '﷼', 'ISK' => 'kr', 'JMD' => '$',
				'JOD' => 'JD', 'JPY' => '¥', 'KES' => 'KSh', 'KGS' => 'som', 'KHR' => '៛',
				'KMF' => 'CF', 'KRW' => '₩', 'KWD' => 'KD', 'KYD' => '$', 'KZT' => '₸',
				'LAK' => '₭', 'LBP' => 'L£', 'LKR' => 'Rs', 'LRD' => '$', 'LSL' => 'L',
				'LYD' => 'LD', 'MAD' => 'DH', 'MDL' => 'L', 'MGA' => 'Ar', 'MKD' => 'ден',
				'MMK' => 'K', 'MNT' => '₮', 'MOP' => 'MOP$', 'MRU' => 'UM', 'MUR' => '₨',
				'MVR' => 'Rf', 'MWK' => 'MK', 'MXN' => '$', 'MYR' => 'RM', 'MZN' => 'MT',
				'NAD' => '$', 'NGN' => '₦', 'NIO' => 'C$', 'NOK' => 'kr', 'NPR' => 'Rs',
				'NZD' => '$', 'OMR' => 'RO', 'PAB' => 'B/.', 'PEN' => 'S/.', 'PGK' => 'K',
				'PHP' => '₱', 'PKR' => '₨', 'PLN' => 'zł', 'PYG' => '₲', 'QAR' => 'QR',
				'RON' => 'lei', 'RSD' => 'дин.', 'RUB' => '₽', 'RWF' => 'FRw', 'SAR' => '﷼',
				'SBD' => '$', 'SCR' => 'SR', 'SDG' => 'SDG', 'SEK' => 'kr', 'SGD' => '$',
				'SHP' => '£', 'SLE' => 'Le', 'SOS' => 'Sh.So.', 'SRD' => '$', 'SSP' => 'SS£',
				'STN' => 'Db', 'SVC' => '₡', 'SYP' => '£S', 'SZL' => 'E', 'THB' => '฿',
				'TJS' => 'SM', 'TMT' => 'T', 'TND' => 'DT', 'TOP' => 'T$', 'TRY' => '₺',
				'TTD' => 'TT$', 'TWD' => 'NT$', 'TZS' => 'TSh', 'UAH' => '₴', 'UGX' => 'USh',
				'USD' => '$', 'UYU' => '$U', 'UZS' => 'soʻm', 'VES' => 'Bs.S', 'VND' => '₫',
				'VUV' => 'VT', 'WST' => 'WS$', 'XAF' => 'FCFA', 'XCD' => 'EC$', 'XOF' => 'CFA',
				'XPF' => '₣', 'YER' => '﷼', 'ZAR' => 'R', 'ZMW' => 'ZK', 'ZWL' => 'Z$',
			];
			$symbols = apply_filters( 'codeclove_currency_symbols', $symbols );
		}
		$clean = strtoupper( trim( $currency_code ) );
		return $symbols[ $clean ] ?? $clean;
	}
}

if ( ! function_exists( 'codeclove_format_currency' ) ) {
	/**
	 * Formats minor currency units according to school localization settings.
	 */
	function codeclove_format_currency( int $minor, ?string $currency_code = null ): string {
		$settings    = get_option( 'codeclove_settings', [] );
		$loc         = $settings['localization'] ?? [];
		$code        = strtoupper( (string) ( $currency_code ?: ( $loc['currency'] ?? 'USD' ) ) );
		$symbol      = codeclove_get_currency_symbol( $code );
		$position    = $loc['currency_position'] ?? 'left';
		$precision   = isset( $loc['decimal_precision'] ) ? (int) $loc['decimal_precision'] : 2;
		$num_fmt     = $loc['number_format'] ?? 'standard';
		$dec_point   = ( 'european' === $num_fmt ) ? ',' : '.';
		$thousands   = ( 'european' === $num_fmt ) ? '.' : ',';
		$amount      = number_format( $minor / 100, $precision, $dec_point, $thousands );
		$is_compound = mb_strlen( $symbol ) > 1 || (bool) preg_match( '/[a-zA-Z]/', $symbol );
		$sep         = str_contains( $position, 'space' ) || ( $is_compound && ! str_ends_with( $symbol, ' ' ) ) ? ' ' : '';

		return match ( $position ) {
			'right'       => $is_compound ? $amount . ' ' . $symbol : $amount . $symbol,
			'right_space' => $amount . ' ' . $symbol,
			'left_space'  => $symbol . ' ' . $amount,
			default       => $symbol . $sep . $amount,
		};
	}
}
