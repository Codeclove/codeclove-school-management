<?php
/**
 * Main CodeClove plugin orchestrator class.
 *
 * Handles activation, deactivation, singleton instantiation,
 * and boots core subsystems.
 *
 * @package CodeClove\Core
 */

declare( strict_types=1 );

namespace CodeClove\Core;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use CodeClove\Api\RestApi;
use CodeClove\Database\Migrations;
use CodeClove\Database\Schema;
use CodeClove\Database\Seeders\RolesSeeder;
use CodeClove\Modules\Settings\ReviewPromptService;
use CodeClove\Modules\Settings\SettingsRepository;
/**
 * Class Plugin
 */
final class Plugin {

	/**
	 * The single instance of the class.
	 */
	private static ?self $instance = null;


	/**
	 * Whether the plugin has already booted.
	 */
	private bool $booted = false;
	/**
	 * Private constructor to enforce singleton pattern.
	 */
	private function __construct() {}

	/**
	 * Prevent cloning.
	 */
	private function __clone() {}

	/**
	 * Prevent unserializing.
	 */
	public function __wakeup(): void {
		throw new \RuntimeException( 'Cannot unserialize singleton' );
	}

	/**
	 * Returns the singleton instance of the plugin.
	 */
	public static function get_instance(): self {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}

		return self::$instance;
	}

	// ─── Lifecycle ───────────────────────────────────────────────────────────

	public function activate(): void {
		// Migrations must run first — RolesSeeder reads codeclove_roles which doesn't
		// exist until the schema is created.
		if ( class_exists( Migrations::class ) ) {
			$target_version = defined( 'CODECLOVE_DB_VERSION' ) ? CODECLOVE_DB_VERSION : '1.0.0';
			$this->run_migrations( '0.0.0', $target_version );
		}

		// Load codeclove_settings once and pass it down — avoids a double get_option
		// (seed_defaults and maybe_run_migrations both read the same option).
		$settings = (array) get_option( 'codeclove_settings', [] );
		$this->seed_defaults( $settings );

		if ( class_exists( RolesSeeder::class ) ) {
			RolesSeeder::run();
		}

		// Register custom WordPress roles for school user classes.
		add_role( 'codeclove_staff', __( 'School Staff', 'codeclove-school-management' ), [ 'read' => true, 'upload_files' => true ] );
		$staff_role = get_role( 'codeclove_staff' );
		if ( $staff_role && ! $staff_role->has_cap( 'upload_files' ) ) {
			$staff_role->add_cap( 'upload_files' );
		}
		add_role( 'codeclove_guardian', __( 'School Guardian', 'codeclove-school-management' ), [] );
		add_role( 'codeclove_student', __( 'School Student', 'codeclove-school-management' ), [] );
		// Schedule daily cron event to update overdue invoices.
		if ( ! wp_next_scheduled( 'codeclove_update_overdue_invoices' ) ) {
			wp_schedule_event( time(), 'daily', 'codeclove_update_overdue_invoices' );
		}

		ReviewPromptService::ensure_installed_at();

		// Set transient to redirect to the dashboard on first activation (skip CLI / bulk / network).
		$is_cli = defined( 'WP_CLI' ) && WP_CLI;
		if ( ! $is_cli && ! is_network_admin() ) {
			set_transient( '_codeclove_activation_redirect', true, 60 );
		}

		do_action( 'codeclove_activate' );

		flush_rewrite_rules();
	}

	/**
	 * Called on plugin deactivation.
	 * Does NOT drop tables or remove roles — use uninstall.php for cleanup per WordPress.org guidelines.
	 */
	public function deactivate(): void {
		wp_clear_scheduled_hook( 'codeclove_update_overdue_invoices' );
		do_action( 'codeclove_deactivate' );
		flush_rewrite_rules();
	}

	// ─── Bootstrap ───────────────────────────────────────────────────────────

	public function run(): void {
		if ( $this->booted ) {
			return;
		}
		$this->booted = true;

		$rest = new RestApi();

		add_action( 'init', [ $this, 'init' ] );
		add_action( 'admin_init', [ $this, 'maybe_activation_redirect' ] );
		add_action( 'admin_menu', [ $this, 'register_admin_menu' ] );
		add_action( 'admin_notices', static fn() => do_action( 'codeclove_admin_notices' ) );
		add_action( 'admin_notices', [ $this, 'maybe_render_review_notice' ] );
		$is_pro = defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO;
		if ( $is_pro ) {
			add_action( 'admin_notices', [ $this, 'maybe_show_pro_welcome_notice' ] );
		}
		add_action( 'rest_api_init', [ $rest, 'register_routes' ] );

		// Run migrations when the plugin's DB version is outdated.
		add_action( 'plugins_loaded', [ $this, 'maybe_run_migrations' ] );

		// Daily cron listeners.
		add_action( 'codeclove_update_overdue_invoices', [ $this, 'update_overdue_invoices' ] );

		if ( class_exists( '\CodeClove\Modules\Notifications\NotificationsService' ) ) {
			( new \CodeClove\Modules\Notifications\NotificationsService() )->init();
		}
		// Register Admissions Public Shortcodes.
		if ( class_exists( '\CodeClove\Modules\Admissions\Shortcodes' ) ) {
			\CodeClove\Modules\Admissions\Shortcodes::register();
		}

		// Register Student & Guardian Portal Public Shortcode.
		if ( class_exists( '\CodeClove\Modules\Portal\PortalShortcode' ) ) {
			\CodeClove\Modules\Portal\PortalShortcode::register();
		}

		// Initialize Media & Document access protection and direct request interception.
		if ( class_exists( '\CodeClove\Modules\Media\MediaController' ) ) {
			\CodeClove\Modules\Media\MediaController::init();
		}
		// Customize staff and administration login branding.
		if ( class_exists( '\CodeClove\Core\LoginCustomizer' ) ) {
			\CodeClove\Core\LoginCustomizer::register();
		}

		// Redirect on login based on user roles.
		add_filter( 'login_redirect', [ $this, 'handle_login_redirect' ], 10, 3 );

		// Hide WP admin bar for portal-only roles.
		add_filter( 'show_admin_bar', [ $this, 'hide_admin_bar_for_portal_users' ] );

		// Restrict student and guardian portal accounts from accessing wp-admin.
		add_action( 'admin_init', [ $this, 'restrict_admin_access_for_portal_users' ] );

		// Add Settings and Upgrade / License links on plugins.php.
		$basename = defined( 'CODECLOVE_BASENAME' ) ? CODECLOVE_BASENAME : plugin_basename( defined( 'CODECLOVE_FILE' ) ? CODECLOVE_FILE : __DIR__ . '/../../codeclove-school-management.php' );
		add_filter( 'plugin_action_links_' . $basename, [ $this, 'add_plugin_action_links' ] );
		add_filter( 'network_admin_plugin_action_links_' . $basename, [ $this, 'add_plugin_action_links' ] );

		// Label assigned CodeClove shortcode pages in WordPress Admin -> Pages list.
		add_filter( 'display_post_states', [ $this, 'add_shortcode_page_states' ], 10, 2 );

		// Voluntary deactivation feedback survey on plugins.php (Free edition only).
		$is_pro = defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO;
		if ( ! $is_pro ) {
			\CodeClove\Modules\Settings\DeactivationFeedback::register();
		}
	}

	// ─── Admin Menu ──────────────────────────────────────────────────────────

	/**
	 * Registers the CodeClove top-level admin menu entry and hooks the fullscreen renderer.
	 */
	public function register_admin_menu(): void {
		$is_pro    = defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO;
		$menu_slug = 'codeclove-school-management';
		$page_hook = add_menu_page(
			__( 'School Management', 'codeclove-school-management' ),
			__( 'School Management', 'codeclove-school-management' ),
			'read',                          // CodeClove RBAC controls real access.
			$menu_slug,
			static fn() => null,             // Unreachable: load-{page} hook exits first.
			'dashicons-welcome-learn-more',  // Replaced by React icon in the app.
			30
		);

		// Explicitly register the primary dashboard submenu item so it displays as "Dashboard" instead of repeating "School Management".
		add_submenu_page(
			$menu_slug,
			__( 'School Management Dashboard', 'codeclove-school-management' ),
			__( 'Dashboard', 'codeclove-school-management' ),
			'read',
			$menu_slug,
			static fn() => null
		);

		global $submenu;
		if ( isset( $submenu[ $menu_slug ][0][0] ) ) {
			$submenu[ $menu_slug ][0][0] = __( 'Dashboard', 'codeclove-school-management' );
		}

		// In Free version only: register submenu item highlighting the Pro upgrade.
		if ( ! $is_pro ) {
			add_submenu_page(
				$menu_slug,
				__( 'Upgrade to Pro', 'codeclove-school-management' ),
				'<span style="color:#f59e0b;font-weight:600;">' . esc_html__( 'Upgrade to Pro ↗', 'codeclove-school-management' ) . '</span>',
				'read',
				$menu_slug . '#/pro-upgrade',
				static fn() => null
			);
		}

		$assets = new Assets();
		add_action( 'load-' . $page_hook, [ $assets, 'render_fullscreen_spa' ] );
	}

	/**
	 * Automatically redirects to the main dashboard upon plugin activation.
	 */
	public function maybe_activation_redirect(): void {
		if (
			wp_doing_ajax()
			|| wp_doing_cron()
			|| ( defined( 'REST_REQUEST' ) && REST_REQUEST )
			|| ( defined( 'WP_CLI' ) && WP_CLI )
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- WP core bulk-activation flag.
			|| isset( $_GET['activate-multi'] )
		) {
			return;
		}

		if ( get_transient( '_codeclove_activation_redirect' ) ) {
			delete_transient( '_codeclove_activation_redirect' );

			if ( ! is_network_admin() && current_user_can( 'manage_options' ) ) {
				// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Reading current WP admin page slug.
				$page = isset( $_GET['page'] ) ? sanitize_text_field( wp_unslash( $_GET['page'] ) ) : '';
				if ( ! str_starts_with( $page, 'codeclove' ) ) {
					$target = SettingsRepository::needs_onboarding()
						? 'admin.php?page=codeclove-school-management#/setup'
						: 'admin.php?page=codeclove-school-management';
					wp_safe_redirect( admin_url( $target ) );
					exit;
				}
			}
		}
	}
	/**
	 * Adds Settings and Upgrade / License links to the plugin action links on plugins.php.
	 *
	 * @param array<string, string> $actions Array of plugin action links.
	 * @return array<string, string> Modified plugin action links.
	 */
	public function add_plugin_action_links( array $actions ): array {
		$is_pro = defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO;

		$custom_actions = [
			'settings' => sprintf(
				'<a href="%s">%s</a>',
				esc_url( admin_url( 'admin.php?page=codeclove-school-management#/settings' ) ),
				esc_html__( 'Settings', 'codeclove-school-management' )
			),
		];

		if ( ! $is_pro ) {
			$custom_actions['upgrade'] = sprintf(
				'<a href="%s" style="color:#d97706;font-weight:600;">%s</a>',
				esc_url( admin_url( 'admin.php?page=codeclove-school-management#/pro-upgrade' ) ),
				esc_html__( 'Upgrade to Pro ↗', 'codeclove-school-management' )
			);
		}

		$merged = array_merge( $custom_actions, $actions );

		return (array) apply_filters( 'codeclove_plugin_action_links', $merged, $is_pro );
	}

	/**
	 * Appends CodeClove page role badges in the WordPress Admin Pages list table.
	 *
	 * @param array<string, string> $post_states Existing post state labels.
	 * @param \WP_Post              $post        Current post object.
	 * @return array<string, string>
	 */
	public function add_shortcode_page_states( array $post_states, \WP_Post $post ): array {
		if ( 'page' !== $post->post_type || 'trash' === $post->post_status ) {
			return $post_states;
		}

		$settings  = get_option( 'codeclove_settings', [] );
		$pages_map = is_array( $settings ) && is_array( $settings['pages'] ?? null ) ? $settings['pages'] : [];
		if ( [] === $pages_map ) {
			return $post_states;
		}

		$definitions = \CodeClove\Modules\Settings\ShortcodePagesService::get_definitions();
		$labels      = [];

		foreach ( $definitions as $key => $def ) {
			if ( (int) ( $pages_map[ $key ] ?? 0 ) === $post->ID ) {
				$labels[] = $def['state_label'];
			}
		}

		if ( [] !== $labels ) {
			$post_states['codeclove_page'] = implode( ', ', $labels );
		}

		return $post_states;
	}
	/**
	 * Initializes plugin components and textdomain.
	 */
	public function init(): void {
		load_plugin_textdomain(
			'codeclove-school-management',
			false,
			dirname( plugin_basename( defined( 'CODECLOVE_FILE' ) ? CODECLOVE_FILE : __FILE__ ) ) . '/languages'
		);

		do_action( 'codeclove_init' );
	}

	/**
	 * Shows a reassuring welcome notice when Pro is active alongside Free.
	 */
	public function maybe_show_pro_welcome_notice(): void {
		if ( ! current_user_can( 'activate_plugins' ) ) {
			return;
		}

		$active_plugins = (array) get_option( 'active_plugins', [] );
		if ( is_multisite() ) {
			$active_plugins = array_merge( $active_plugins, array_keys( (array) get_site_option( 'active_sitewide_plugins', [] ) ) );
		}

		$free_active = false;
		foreach ( $active_plugins as $plugin ) {
			if ( str_starts_with( (string) $plugin, 'codeclove-school-management/' ) ) {
				$free_active = true;
				break;
			}
		}

		if ( ! $free_active ) {
			return;
		}

		printf(
			'<div class="notice notice-success is-dismissible"><p><strong>%s:</strong> %s</p></div>',
			esc_html__( 'School Management Pro Activated', 'codeclove-school-management' ),
			esc_html__( 'All your existing school data, students, and settings are active in Pro. You may safely deactivate and remove the Free version at your convenience.', 'codeclove-school-management' )
		);
	}

	/**
	 * Shows an admin notice if Pro is active without a valid license key.
	 */
	public function maybe_show_license_notice(): void {
		do_action( 'codeclove_license_notice' );
	}

	/**
	 * Renders the milestone review prompt notice in WordPress admin.
	 */
	public function maybe_render_review_notice(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		// WordPress.org compliance: Only render on CodeClove screen, never on unrelated core WP screens (e.g. edit.php, plugins.php).
		$page = isset( $_GET['page'] ) ? sanitize_text_field( wp_unslash( $_GET['page'] ) ) : '';
		if ( 'codeclove-school-management' !== $page ) {
			return;
		}
		$status = ReviewPromptService::get_status();
		if ( empty( $status['should_show'] ) ) {
			return;
		}

		$review_url     = esc_url( $status['review_url'] ?? ReviewPromptService::REVIEW_URL );
		$support_url    = esc_url( $status['support_url'] ?? ReviewPromptService::SUPPORT_URL );
		$rest_url       = esc_url( rest_url( 'codeclove/v1/review-prompt/dismiss' ) );
		$nonce          = esc_attr( wp_create_nonce( 'wp_rest' ) );
		$students_count = (int) ( $status['students_count'] ?? 0 );
		$days_passed    = (int) ( $status['days_passed'] ?? 0 );
		$reason         = (string) ( $status['trigger_reason'] ?? '' );

		if ( 'students_count' === $reason ) {
			$message = sprintf(
				/* translators: %d: number of students */
				__( 'Congratulations on enrolling %d students! We hope CodeClove is making your school administration easier. Could you take 30 seconds to rate us on WordPress.org?', 'codeclove-school-management' ),
				$students_count
			);
		} else {
			$message = sprintf(
				/* translators: %d: number of days */
				__( "You've been using CodeClove for %d days! If you find it helpful, we'd love an honest review on WordPress.org.", 'codeclove-school-management' ),
				$days_passed
			);
		}
		?>
		<div id="codeclove-review-admin-notice" class="notice notice-info is-dismissible" style="padding: 12px 16px; border-left-color: #f59e0b; position: relative;">
			<div style="display: flex; align-items: flex-start; gap: 12px;">
			<div style="font-size: 20px; line-height: 1; margin-top: 2px;" aria-hidden="true">🎓</div>
				<div style="flex: 1;">
					<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
						<strong style="font-size: 14px; color: #1e293b;"><?php esc_html_e( 'Loving CodeClove?', 'codeclove-school-management' ); ?></strong>
						<span style="color: #f59e0b; font-size: 14px; letter-spacing: 1px;">★★★★★</span>
					</div>
					<p style="margin: 0 0 10px 0; color: #475569; font-size: 13px; line-height: 1.5;">
						<?php echo esc_html( $message ); ?>
					</p>
					<div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
						<a href="<?php echo esc_url( $review_url ); ?>" target="_blank" rel="noopener noreferrer" class="button button-primary codeclove-review-btn" data-action="reviewed" style="background: #2563eb; border-color: #2563eb;">
					<?php esc_html_e( 'Leave a Review', 'codeclove-school-management' ); ?>
						</a>
						<button type="button" class="button button-secondary codeclove-review-btn" data-action="maybe_later">
							<?php esc_html_e( 'Remind Me Later (14 Days)', 'codeclove-school-management' ); ?>
						</button>
						<a href="<?php echo esc_url( $support_url ); ?>" target="_blank" rel="noopener noreferrer" class="button button-secondary">
							<?php esc_html_e( 'Support Forum', 'codeclove-school-management' ); ?>
						</a>
						<button type="button" class="button button-link codeclove-review-btn" data-action="never" style="color: #64748b; text-decoration: none;">
							<?php esc_html_e( 'Never Ask Again', 'codeclove-school-management' ); ?>
						</button>
						<button type="button" class="button button-link codeclove-review-btn" data-action="reviewed" style="color: #64748b; text-decoration: none;">
							<?php esc_html_e( 'Already Reviewed', 'codeclove-school-management' ); ?>
						</button>
				</div>
			</div>
			<script>
			(function() {
				var notice = document.getElementById('codeclove-review-admin-notice');
				if (!notice) return;

				function dismiss(action) {
					fetch('<?php echo esc_url_raw( $rest_url ); ?>', {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							'X-WP-Nonce': '<?php echo esc_js( $nonce ); ?>'
						},
						body: JSON.stringify({ action: action })
					}).catch(function(err) {
						console.error('CodeClove review dismiss error:', err);
					});
				}

				var buttons = notice.querySelectorAll('.codeclove-review-btn');
				buttons.forEach(function(btn) {
					btn.addEventListener('click', function() {
						var action = btn.getAttribute('data-action');
						if (action) {
							dismiss(action);
						}
						if (btn.tagName.toLowerCase() !== 'a') {
							notice.remove();
						} else {
							setTimeout(function() { notice.remove(); }, 500);
						}
					});
				});

				notice.addEventListener('click', function(e) {
					if (e.target.classList.contains('notice-dismiss')) {
						dismiss('maybe_later');
					}
				});
			})();
			</script>
		</div>
		<?php
	}

	// ─── Migrations ──────────────────────────────────────────────────────────

	/**
	 * Runs DB migrations when the stored schema version is outdated.
	 */
	public function maybe_run_migrations(): void {
		$settings       = get_option( 'codeclove_settings', [] );
		$stored_version = (string) ( $settings['schema_version'] ?? '0.0.0' );

		$db_version = defined( 'CODECLOVE_DB_VERSION' ) ? CODECLOVE_DB_VERSION : '1.0.0';

		if ( version_compare( $stored_version, $db_version, '<' ) || ! Migrations::is_schema_installed() ) {
			$this->run_migrations( $stored_version, $db_version );
		}
	}

	public function run_migrations( string $installed_version = '0.0.0', string $target_version = '' ): void {
		if ( empty( $target_version ) ) {
			$target_version = defined( 'CODECLOVE_DB_VERSION' ) ? CODECLOVE_DB_VERSION : '1.0.0';
		}
		Migrations::run();
		do_action( 'codeclove_run_migrations', $installed_version, $target_version );
	}

	// ─── Seeding ─────────────────────────────────────────────────────────────

	/**
	 * Seeds default plugin settings and roles on first activation.
	 *
	 * On fresh installs, populates all default sections.
	 * On existing installs, only stamps schema/plugin versions (preserving data).
	 * New setting sections introduced in future versions are seeded here on upgrade.
	 */
	private function seed_defaults( array $settings = [] ): void {
		if ( ! is_array( $settings ) ) {
			$settings = [];
		}
		// Caller may pass pre-loaded settings to avoid a redundant get_option().
		if ( empty( $settings ) ) {
			$settings = get_option( 'codeclove_settings', [] );
			if ( ! is_array( $settings ) ) {
				$settings = [];
			}
		}

		// Seed all default sections on fresh installs (education_system is the
		// canonical marker — if it's missing, the install is new or corrupted).
		if ( empty( $settings['education_system'] ) ) {
			$default_preset_code = \CodeClove\Modules\Settings\PresetsService::detect_default_preset();
			$presets_service     = new \CodeClove\Modules\Settings\PresetsService();
			$preset_data         = $presets_service->get_preset_data( $default_preset_code );

			if ( $preset_data ) {
				$settings['education_system'] = array_merge(
					[
						'preset'                       => $default_preset_code,
						'preset_name'                  => $preset_data['name'] ?? $default_preset_code,
						'preset_version'               => $preset_data['version'] ?? '1.0.0',
						'customized'                   => false,
						'new_session_classes_creation' => 'defaults',
					],
					$preset_data['education_system'] ?? []
				);
				$settings['labels']           = $preset_data['labels'] ?? [];
				$settings['localization']     = $preset_data['localization'] ?? [];
				$settings['identifiers']      = $preset_data['identifiers'] ?? [];
			} else {
				$settings['education_system'] = [
					'preset'                    => 'US',
					'preset_name'               => 'Grade & Section (K-12)',
					'customized'                => false,
					'academic_year_start_month' => 9,
					'academic_year_end_month'   => 6,
					'date_format'               => 'm/d/Y',
					'time_format'               => 'g:i A',
					'timezone'                  => function_exists( 'wp_timezone_string' ) ? wp_timezone_string() : 'UTC',
					'currency'                  => 'USD',
					'language'                  => 'site_default',
					'rtl'                       => is_rtl(),
				];
				$settings['labels']           = [
					'academic_session' => [ 'singular' => 'School Year', 'plural' => 'School Years' ],
					'academic_term'    => [ 'singular' => 'Semester',    'plural' => 'Semesters'    ],
					'academic_unit'    => [ 'singular' => 'Grade',       'plural' => 'Grades'       ],
					'academic_group'   => [ 'singular' => 'Section',     'plural' => 'Sections'     ],
				];
			}
			$settings['school']           = [
				'name'  => get_bloginfo( 'name' ),
				'email' => get_bloginfo( 'admin_email' ),
			];
			$settings['appearance']       = [
				'mode'             => 'light',
				'layout'           => 'boxed',
				'sidebar_density'  => 'comfortable',
				'table_density'    => 'comfortable',
				'ui_scale'         => '100%',
			];
		}

		$db_version      = defined( 'CODECLOVE_DB_VERSION' ) ? CODECLOVE_DB_VERSION : '1.0.0';
		$plugin_version  = defined( 'CODECLOVE_VERSION' ) ? CODECLOVE_VERSION : '1.0.0';

		// Always stamp current versions and persist.
		$settings['schema_version'] = $db_version;
		$settings['plugin_version'] = $plugin_version;
		update_option( 'codeclove_settings', $settings, false );
	}

	/**
	 * Handler for updating overdue invoices daily cron task.
	 */
	public function update_overdue_invoices(): void {
		if ( class_exists( '\CodeClove\Modules\Finance\FinanceService' ) ) {
			$finance_service = new \CodeClove\Modules\Finance\FinanceService();
			$finance_service->update_overdue_invoices();
		}

		// Delete old logs based on retention settings.
		$settings = get_option( 'codeclove_settings', [] );
		$retention_days = (int) ( $settings['system']['log_retention_days'] ?? 0 );
		if ( $retention_days > 0 ) {
			global $wpdb;
			if ( class_exists( '\CodeClove\Database\Schema' ) ) {
				// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Daily cron log retention pruning.
				$wpdb->query(
					$wpdb->prepare(
						'DELETE FROM %i WHERE created_at < DATE_SUB( UTC_TIMESTAMP(), INTERVAL %d DAY )',
						\CodeClove\Database\Schema::app_logs(),
						$retention_days
					)
				);
			}
		}
	}

	/**
	 * Handle login redirects for CodeClove user roles.
	 *
	 * The third param is WP_User|WP_Error (not nullable) — widen the hint to
	 * mixed so strict_types=1 doesn't throw a TypeError on failed logins.
	 */
	public function handle_login_redirect( string $redirect_to, string $request, mixed $user ): string {
		if ( ! $user instanceof \WP_User ) {
			return $redirect_to;
		}

		// Never hijack login redirects for WordPress administrators.
		if ( $user->has_cap( 'manage_options' ) ) {
			return $redirect_to;
		}

		$menu_slug = 'codeclove-school-management';

		if ( $user->has_cap( 'codeclove_staff' ) ) {
			return admin_url( 'admin.php?page=' . $menu_slug );
		}

		if ( self::is_portal_only_user( $user ) ) {
			$target = ! empty( $request ) ? $request : $redirect_to;
			if ( ! empty( $target ) && ! str_contains( $target, 'wp-admin' ) && ! str_contains( $target, 'wp-login.php' ) ) {
				return $target;
			}
			return function_exists( 'codeclove_get_portal_url' ) ? codeclove_get_portal_url() : home_url( '/student-portal/' );
		}

		return $redirect_to;
	}

	/**
	 * Determines whether a WordPress user is a student/guardian portal-only account.
	 *
	 * Checks custom roles first (zero extra queries for normal/staff/admin users),
	 * then falls back to active links in the students/guardians tables so accounts
	 * linked without the custom role (e.g. legacy/seeded rows) stay scoped to the portal.
	 */
	public static function is_portal_only_user( \WP_User $user ): bool {
		if ( $user->ID <= 0 ) {
			return false;
		}

		$roles = (array) $user->roles;
		if (
			$user->has_cap( 'manage_options' )
			|| in_array( 'codeclove_staff', $roles, true )
			|| $user->has_cap( 'codeclove_staff' )
		) {
			return false;
		}

		if (
			in_array( 'codeclove_guardian', $roles, true )
			|| in_array( 'codeclove_student', $roles, true )
			|| $user->has_cap( 'codeclove_guardian' )
			|| $user->has_cap( 'codeclove_student' )
		) {
			return true;
		}

		global $wpdb;
		if ( ! isset( $wpdb ) ) {
			return false;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fallback lookup for portal users missing custom WP role.
		$linked_student = $wpdb->get_var(
			$wpdb->prepare(
				'SELECT 1 FROM %i WHERE user_id = %d AND deleted_at IS NULL LIMIT 1',
				Schema::students(),
				$user->ID
			)
		);
		if ( $linked_student ) {
			return true;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fallback lookup for portal users missing custom WP role.
		$linked_guardian = $wpdb->get_var(
			$wpdb->prepare(
				'SELECT 1 FROM %i WHERE user_id = %d AND deleted_at IS NULL LIMIT 1',
				Schema::guardians(),
				$user->ID
			)
		);
		return (bool) $linked_guardian;
	}

	/**
	 * Hide admin bar for portal-only roles.
	 */
	public function hide_admin_bar_for_portal_users( bool $show ): bool {
		if ( ! is_user_logged_in() ) {
			return $show;
		}

		$user = wp_get_current_user();
		if ( self::is_portal_only_user( $user ) ) {
			return false;
		}

		return $show;
	}

	/**
	 * Blocks student and guardian portal accounts from accessing wp-admin.
	 */
	public function restrict_admin_access_for_portal_users(): void {
		if ( wp_doing_ajax() || ( defined( 'DOING_CRON' ) && DOING_CRON ) ) {
			return;
		}

		$user = wp_get_current_user();
		if ( self::is_portal_only_user( $user ) ) {
			$target = function_exists( 'codeclove_get_portal_url' ) ? codeclove_get_portal_url() : home_url( '/student-portal/' );
			wp_safe_redirect( $target );
			exit;
		}
	}

}
