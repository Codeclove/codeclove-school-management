<?php
/**
 * Asset management and fullscreen SPA renderer.
 *
 * Renders the isolated fullscreen SPA and completely bypasses the WordPress
 * admin chrome, header, footer, and scripts.
 *
 * @package CodeClove\Core
 */

declare( strict_types=1 );

namespace CodeClove\Core;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class Assets
 */
final class Assets {

	private const JS_HANDLE  = 'codeclove-admin';
	private const CSS_HANDLE = 'codeclove-admin-css';

	/**
	 * Resolves build dir.
	 */
	private static function get_build_dir(): string {
		$dir = defined( 'CODECLOVE_DIR' ) ? CODECLOVE_DIR : '';
		return $dir . 'assets/build/admin/';
	}

	/**
	 * Resolves build url.
	 */
	private static function get_build_url(): string {
		$url = defined( 'CODECLOVE_URL' ) ? CODECLOVE_URL : '';
		return $url . 'assets/build/admin/';
	}

	/**
	 * Renders the fullscreen isolated SPA and terminates the request.
	 * Hooked to load-{page_hook}.
	 */
	public function render_fullscreen_spa(): void {
		// Prevent page caching.
		nocache_headers();

		$user_id = get_current_user_id();
		$menu_slug = 'codeclove-school-management';
		if ( ! $user_id ) {
			wp_safe_redirect( wp_login_url( admin_url( 'admin.php?page=' . $menu_slug ) ) );
			exit;
		}

		do_action( 'codeclove_admin_spa_access' );


		// Students, guardians, and users without staff permissions must never access the admin SPA.
		if ( ! current_user_can( 'manage_options' ) ) {
			$has_perms = class_exists( Permissions::class ) ? ! empty( Permissions::get_user_permissions( $user_id ) ) : false;
			if (
				current_user_can( 'codeclove_guardian' )
				|| current_user_can( 'codeclove_student' )
				|| ! $has_perms
			) {
				wp_die(
					esc_html__( 'You do not have permission to access the School Management administration panel.', 'codeclove-school-management' ),
					esc_html__( 'Access Denied', 'codeclove-school-management' ),
					[ 'response' => 403 ]
				);
			}
		}


		$config_json = wp_json_encode( $this->build_config(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT );

		// Dev server: if Vite dev server is running on localhost, load directly for live HMR.
		if ( $this->is_vite_dev_active() ) {
			// phpcs:disable WordPress.WP.EnqueuedResources.NonEnqueuedScript
			$head_extras = implode( "\n\t\t", [
				'<script type="module">',
				"\timport RefreshRuntime from 'http://localhost:5174/@react-refresh';",
				"\tRefreshRuntime.injectIntoGlobalHook(window);",
				"\twindow.\$RefreshReg$ = () => {};",
				"\twindow.\$RefreshSig$ = () => (type) => type;",
				"\twindow.__vite_plugin_react_preamble_installed__ = true;",
				'</script>',
				'<script type="module" src="http://localhost:5174/@vite/client"></script>',
				'<script>',
				"\twindow.CodeCloveConfig = {$config_json};",
				'</script>',
			] );
			$body_scripts = '<script type="module" src="http://localhost:5174/src/main.tsx"></script>';
			// phpcs:enable WordPress.WP.EnqueuedResources.NonEnqueuedScript

			$this->render_html( $head_extras, $body_scripts );
			return;
		}

		$build_dir = self::get_build_dir();
		$build_url = self::get_build_url();
		$js_path   = $build_dir . 'index.js';
		$version   = ( defined( 'WP_DEBUG' ) && WP_DEBUG && file_exists( $js_path ) )
			? (string) filemtime( $js_path )
			: ( defined( 'CODECLOVE_VERSION' ) ? CODECLOVE_VERSION : '1.0.0' );
		$css_path = $build_dir . 'index.css';

		if ( ! file_exists( $js_path ) ) {
			wp_die(
				esc_html__( 'School Management admin bundle not found. Please run "npm run build" in the admin directory.', 'codeclove-school-management' )
			);
		}

		// Enqueue via WordPress APIs — satisfies WP.org review requirements.
		if ( file_exists( $css_path ) ) {
			wp_enqueue_style( self::CSS_HANDLE, $build_url . 'index.css', [], $version );
		}
		wp_enqueue_script( self::JS_HANDLE, $build_url . 'index.js', [], $version, true );

		// Inline config — output is wp_json_encode()'d with full HEX escaping; safe.
		wp_add_inline_script( self::JS_HANDLE, 'window.CodeCloveConfig = ' . $config_json . ';', 'before' );

		$this->render_html();
	}

	/**
	 * Checks if Vite dev server is running on localhost for live development.
	 *
	 * @return bool
	 */
	private function is_vite_dev_active(): bool {
		if ( ! ( defined( 'CODECLOVE_DEV' ) && CODECLOVE_DEV ) ) {
			return false;
		}

		foreach ( [ 'http://localhost:5174/@vite/client', 'http://127.0.0.1:5174/@vite/client' ] as $url ) {
			$response = wp_remote_get(
				$url,
				[
					'timeout'   => 0.3,
					'sslverify' => false,
				]
			);

			if ( ! is_wp_error( $response ) && 200 === (int) wp_remote_retrieve_response_code( $response ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Renders the fullscreen HTML shell using WP's enqueue queue, then exits.
	 *
	 * @param string $head_extras  Dev-only raw HTML for <head> (Vite HMR preamble).
	 * @param string $body_scripts Dev-only raw HTML before </body> (Vite app entry).
	 */
	private function render_html( string $head_extras = '', string $body_scripts = '' ): void {
		$plugin_url  = defined( 'CODECLOVE_URL' ) ? CODECLOVE_URL : '';
		$settings    = get_option( 'codeclove_settings', [] );
		$school_name = ! empty( $settings['school']['name'] ) ? (string) $settings['school']['name'] : __( 'School Management', 'codeclove-school-management' );
		$logo_url    = ! empty( $settings['school']['logo'] ) ? (string) $settings['school']['logo'] : ( $plugin_url . 'assets/defaults/logo.svg' );

		// WordPress 6.4+ deprecated print_emoji_styles() on wp_print_styles/admin_print_styles.
		// Core unhooks it inside wp_enqueue_emoji_styles() during standard enqueue actions.
		// Since our fullscreen SPA shell prints styles directly on load-{$hook}, remove the
		// deprecated handler (same pattern WordPress core uses in wp-includes/block-editor.php).
		remove_action( 'wp_print_styles', 'print_emoji_styles' );
		remove_action( 'admin_print_styles', 'print_emoji_styles' );
		?>
		<!DOCTYPE html>
		<html <?php language_attributes(); ?>>
		<head>
			<meta charset="<?php bloginfo( 'charset' ); ?>">
			<meta name="viewport" content="width=device-width, initial-scale=1.0">
			<title><?php echo esc_html( $school_name ); ?></title>
			<link rel="icon" href="<?php echo esc_url( $logo_url ); ?>">
			<link rel="shortcut icon" href="<?php echo esc_url( $logo_url ); ?>">
			<?php wp_print_styles(); wp_print_head_scripts(); ?>
			<?php if ( $head_extras ) : ?>
				<?php echo $head_extras; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Dev-only Vite preamble ?>
			<?php endif; ?>
		</head>
		<body>
			<div id="codeclove-root"></div>
			<?php wp_print_footer_scripts(); ?>
			<?php if ( $body_scripts ) : ?>
				<?php echo $body_scripts; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Dev-only Vite entry ?>
			<?php endif; ?>
		</body>
		</html>
		<?php
		exit;
	}
	/**
	 * Determines whether a user can trigger/access the initial /setup wizard.
	 *
	 * @param bool               $is_admin    WordPress manage_options capability flag.
	 * @param array<int, string> $permissions Resolved CodeClove permission keys (or ['*']).
	 */
	public static function can_user_onboard( bool $is_admin, array $permissions ): bool {
		return $is_admin
			|| in_array( '*', $permissions, true )
			|| ( in_array( 'settings.manage', $permissions, true ) && in_array( 'academic_sessions.add', $permissions, true ) );
	}

	/**
	 * Builds config payload passed to the frontend via window.CodeCloveConfig.
	 *
	 * @return array<string, mixed>
	 */
	private function build_config(): array {
		$user    = wp_get_current_user();
		$user_id = (int) $user->ID;
		$is_admin = user_can( $user_id, 'manage_options' );

		// WP admins always have full access — skip the DB query entirely.
		// For CodeClove Owner role users, get_user_permissions() returns ['*' => true].
		// The frontend must treat a permissions array containing '*' as "all granted".
		$permissions = $is_admin
			? [ '*' ]
			: array_keys( Permissions::get_user_permissions( $user_id ) );

		global $wpdb;
		$staff_id = null;
		if ( $user_id > 0 ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Resolving staff member profile id.
			$staff_id = $wpdb->get_var(
				$wpdb->prepare(
					'SELECT id FROM %i WHERE user_id = %d AND deleted_at IS NULL',
					\CodeClove\Database\Schema::staff_members(),
					$user_id
				)
			);
			$staff_id = $staff_id ? (int) $staff_id : null;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Resolving current active session for frontend bootstrap.
		$session_row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT id, name, status FROM %i ORDER BY is_current DESC, (status = "active") DESC, id DESC LIMIT 1',
				\CodeClove\Database\Schema::sessions()
			),
			ARRAY_A
		);
		$current_session = $session_row ? [
			'id'     => (int) $session_row['id'],
			'label'  => trim( (string) preg_replace( '/\s*academic\s*year/i', '', (string) $session_row['name'] ) ) ?: (string) $session_row['name'],
			'status' => 'draft' === $session_row['status'] ? 'future' : (string) $session_row['status'],
		] : null;
		$is_dev_mode = ( defined( 'CODECLOVE_DEV_TOOLS' ) && CODECLOVE_DEV_TOOLS ) || ( defined( 'CODECLOVE_DEV' ) && CODECLOVE_DEV ) || ( defined( 'WP_RUNNING_TESTS' ) && WP_RUNNING_TESTS );
 		$is_pro      = defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO;
 		$pro_url     = 'https://codeclove.com/plugins/codeclove-school-management-pro/?utm_source=wp_plugin&utm_medium=pro_page&utm_campaign=upgrade';
		$settings    = get_option( 'codeclove_settings', [] );
		$is_rtl      = is_rtl() || ! empty( $settings['localization']['rtl'] ?? false );
		$plugin_url  = defined( 'CODECLOVE_URL' ) ? CODECLOVE_URL : '';
		$version     = defined( 'CODECLOVE_VERSION' ) ? CODECLOVE_VERSION : '1.0.0';
		$preset_code = strtoupper( (string) ( $settings['education_system']['preset'] ?? \CodeClove\Modules\Settings\PresetsService::detect_default_preset() ) );
		$stored_name = (string) ( $settings['education_system']['preset_name'] ?? '' );
		$preset_name = \CodeClove\Modules\Settings\PresetsService::normalize_preset_name( $stored_name, $preset_code );

		$onboarding_status = is_array( $settings ) ? (string) ( $settings['onboarding']['status'] ?? 'pending' ) : 'pending';
		$can_onboard       = self::can_user_onboard( $is_admin, $permissions );
		$needs_setup       = $can_onboard && \CodeClove\Modules\Settings\SettingsRepository::needs_onboarding( null !== $session_row );

		return [
			'restUrl'     => rest_url( 'codeclove/v1/' ),
			'nonce'       => wp_create_nonce( 'wp_rest' ),
			'adminUrl'    => admin_url( 'admin.php?page=codeclove-school-management' ),
			'wpAdminUrl'  => admin_url(),
			'logoutUrl'   => wp_logout_url( admin_url() ),
			'pluginUrl'   => $plugin_url,
			'portalUrl'   => function_exists( 'codeclove_get_portal_url' ) ? codeclove_get_portal_url() : home_url( '/student-portal/' ),
			'version'     => $version,
			'devMode'     => (bool) $is_dev_mode,
			'isPro'       => (bool) $is_pro,
			'isPaid'      => codeclove_is_paid(),
			'isDemo'      => codeclove_is_demo(),
			'preset'      => $preset_code,
			'presetName'  => $preset_name,
			'license'     => \CodeClove\Modules\Settings\SystemReportService::get_sanitized_license_info(),
			'proUrl'         => $pro_url,
			'currentSession' => $current_session,
			'onboarding'     => [
				'status'     => $onboarding_status,
				'needsSetup' => $needs_setup,
			],
			'permissions' => $permissions,
			'locale'      => str_replace( '_', '-', determine_locale() ),
			'rtl'         => (bool) $is_rtl,
			'i18nUrl'     => self::get_i18n_url(),
			'currentUser' => [
				'id'       => $user_id,
				'staff_id' => $staff_id,
				'name'     => $user->display_name,
				'email'    => $user->user_email,
				'avatar'   => get_avatar_url( $user_id, [ 'size' => 64 ] ),
				'isAdmin'  => $is_admin,
			],
			'school'      => [
				'name' => ! empty( $settings['school']['name'] ) ? (string) $settings['school']['name'] : '',
				'code' => ! empty( $settings['school']['code'] ) ? (string) $settings['school']['code'] : '',
				'logo' => ! empty( $settings['school']['logo'] ) ? (string) $settings['school']['logo'] : '',
			],
			'localization' => $settings['localization'] ?? [],
			'reviewPrompt' => \CodeClove\Modules\Settings\ReviewPromptService::get_status(),
			'wpSettings'  => [
				'timezone'           => function_exists( 'wp_timezone_string' ) ? wp_timezone_string() : 'UTC',
				'currentTime'        => function_exists( 'wp_date' ) ? wp_date( 'h:i A (T)' ) : gmdate( 'h:i A (T)' ),
				'locale'             => get_locale(),
				'localeName'         => 'en_US' === get_locale() ? 'English (United States)' : get_locale(),
				'startOfWeek'        => (int) get_option( 'start_of_week', 1 ),
				'dateFormat'         => (string) get_option( 'date_format', 'd/m/Y' ),
				'timeFormat'         => (string) get_option( 'time_format', 'H:i' ),
				'generalSettingsUrl' => admin_url( 'options-general.php' ),
			],
		];
	}

	/**
	 * Returns the URL of the JED translation JSON file for the current locale,
	 * or null for English (no file needed).
	 *
	 * Checks WP_LANG_DIR first (WordPress.org auto-updates), then the plugin's
	 * own languages/ directory.
	 *
	 * The file is served as a static asset — separately cacheable, not inlined
	 * into the HTML. The frontend fetches it before mounting.
	 *
	 * @return string|null
	 */
	public static function get_i18n_url(): ?string {
		$locale = determine_locale();
		$slug   = 'codeclove-school-management-' . $locale . '.json';

		// WP_LANG_DIR takes precedence (WordPress.org translation updates).
		if ( defined( 'WP_LANG_DIR' ) && file_exists( WP_LANG_DIR . '/plugins/' . $slug ) ) {
			return content_url( 'languages/plugins/' . $slug );
		}

		$plugin_dir = defined( 'CODECLOVE_DIR' ) ? CODECLOVE_DIR : '';
		$plugin_url = defined( 'CODECLOVE_URL' ) ? CODECLOVE_URL : '';

		if ( file_exists( $plugin_dir . 'languages/' . $slug ) ) {
			return $plugin_url . 'languages/' . $slug;
		}

		return null;
	}

	/**
	 * Loads JED translation JSON data for the current locale, or null if English.
	 *
	 * @return array<string, mixed>|null
	 */
	public static function get_jed_data(): ?array {
		$locale     = determine_locale();
		$slug       = 'codeclove-school-management-' . $locale . '.json';
		$plugin_dir = defined( 'CODECLOVE_DIR' ) ? CODECLOVE_DIR : '';
		$file       = $plugin_dir . 'languages/' . $slug;

		if ( file_exists( $file ) ) {
			$raw = file_get_contents( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions
			if ( false !== $raw ) {
				$decoded = json_decode( $raw, true );
				return is_array( $decoded ) ? $decoded : null;
			}
		}

		return null;
	}
}
