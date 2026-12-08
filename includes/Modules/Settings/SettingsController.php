<?php
/**
 * Settings REST API controller.
 *
 * Exposes REST routes to read/patch settings, load country presets,
 * and clear option cache. Secured via 'settings.manage' permission.
 *
 * @package CodeClove\Modules\Settings
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use CodeClove\Api\BaseController;
use CodeClove\Database\Schema;
use CodeClove\Shared\AuditLogger;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
/**
 * Class SettingsController
 */
final class SettingsController extends BaseController {

	private SettingsRepository $repository;
	private PresetsService $presets;
	private SettingsValidator $validator;
	private SystemReportService $report_service;
	private ShortcodePagesService $pages_service;

	/**
	 * Constructor.
	 */
	public function __construct() {
		$this->repository     = new SettingsRepository();
		$this->presets        = new PresetsService();
		$this->validator      = new SettingsValidator();
		$this->report_service = new SystemReportService( $this->repository );
		$this->pages_service  = new ShortcodePagesService( $this->repository );
	}

	/**
	 * Registers REST routes.
	 */
	public function register_routes(): void {
		register_rest_route(
			$this->namespace,
			'/settings',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_settings' ],
					'permission_callback' => [ $this, 'check_read_auth' ],
				],
				[
					'methods'             => 'PATCH',
					'callback'            => [ $this, 'update_settings' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/presets',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_presets' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/presets/(?P<code>[a-zA-Z]{2})',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_preset' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/presets/(?P<code>[a-zA-Z]{2})/apply',
			[
				[
					'methods'             => 'POST',
					'callback'            => [ $this, 'apply_preset' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
					'args'                => [
						'mode'            => [
							'required'          => true,
							'type'              => 'string',
							'enum'              => [ 'replace_defaults', 'missing_only', 'preview' ],
							'sanitize_callback' => 'sanitize_text_field',
						],
						'preserve_locale' => [
							'required' => false,
							'type'     => 'boolean',
							'default'  => false,
						],
					],
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/diagnostics',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_diagnostics' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/clear-cache',
			[
				[
					'methods'             => 'POST',
					'callback'            => [ $this, 'clear_cache' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);
		register_rest_route(
			$this->namespace,
			'/settings/health',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_health' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/trash-stats',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_trash_stats' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/purge-trash',
			[
				[
					'methods'             => 'POST',
					'callback'            => [ $this, 'purge_trash' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/pages',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_shortcode_pages' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/pages/search',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'search_shortcode_pages' ],
					'permission_callback' => function ( WP_REST_Request $request ): bool { return $this->can( 'settings.manage', $request ); },
					'args'                => [
						'search' => [
							'required'          => false,
							'type'              => 'string',
							'default'           => '',
							'sanitize_callback' => 'sanitize_text_field',
						],
					],
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/pages/create',
			[
				[
					'methods'             => 'POST',
					'callback'            => [ $this, 'create_shortcode_pages' ],
					'permission_callback' => fn( WP_REST_Request $request ) => $this->can_manage_wp_pages( $request, 'publish_pages' ),
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/settings/pages/(?P<key>[a-z_]+)',
			[
				[
					'methods'             => 'PATCH',
					'callback'            => [ $this, 'update_shortcode_page' ],
					'permission_callback' => fn( WP_REST_Request $request ) => $this->can_manage_wp_pages( $request, 'edit_pages' ),
				],
			]
		);

		register_rest_route(
			$this->namespace,
			'/system/diagnostics',
			[
				[
					'methods'             => 'GET',
					'callback'            => [ $this, 'get_system_diagnostics' ],
					'permission_callback' => [ $this, 'check_read_auth' ],
				],
			]
		);

	}

	/**
	 * Gets the current active settings.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function get_settings( WP_REST_Request $request ): WP_REST_Response {
		$user_id    = get_current_user_id();
		$can_manage = codeclove_user_can( $user_id, 'settings.manage' );

		$settings = $this->repository->get_settings( true );

		if ( ! $can_manage ) {
			// Strip sensitive backend infrastructure configuration for non-administrative viewers
			unset( $settings['notifications'], $settings['system'] );
			if ( isset( $settings['admissions']['notification_recipients'] ) ) {
				unset( $settings['admissions']['notification_recipients'] );
			}
			if ( isset( $settings['staff_onboarding']['notification_recipients'] ) ) {
				unset( $settings['staff_onboarding']['notification_recipients'] );
			}
		}

		return $this->success( $settings );
	}

	/**
	 * Updates settings.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_settings( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$params = $request->get_json_params();

		if ( ! is_array( $params ) ) {
			return $this->error( 'invalid_body', __( 'Request body must be a JSON object.', 'codeclove-school-management' ), 400 );
		}

		$validated = $this->validator->validate_patch( $params );
		if ( is_wp_error( $validated ) ) {
			return $validated;
		}

		$before = $this->repository->get_settings();
		$after  = $this->repository->update_settings( $validated );

		$changed_sections = $this->changed_sections( $before, $after );
		if ( [] !== $changed_sections ) {
			AuditLogger::log(
				'settings.updated',
				[ 'sections' => $changed_sections ]
			);
		}

		if ( isset( $after['notifications']['smtp_password'] ) && ! empty( $after['notifications']['smtp_password'] ) ) {
			$after['notifications']['smtp_password'] = '********';
		}

		return $this->success( $after );
	}

	/**
	 * Gets the list of available presets.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function get_presets( WP_REST_Request $request ): WP_REST_Response {
		return $this->success( $this->presets->get_presets() );
	}

	/**
	 * Gets one country preset.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_preset( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$preset = $this->presets->get_preset_data( (string) $request->get_param( 'code' ) );
		if ( null === $preset ) {
			return $this->error( 'preset_not_found', __( 'Preset not found.', 'codeclove-school-management' ), 404 );
		}

		return $this->success( $preset );
	}

	/**
	 * Applies a preset.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response|WP_Error
	 */
	public function apply_preset( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$code            = (string) $request->get_param( 'code' );
		$mode            = (string) $request->get_param( 'mode' );
		$preserve_locale = (bool) $request->get_param( 'preserve_locale' );

		$result = $this->presets->apply_preset( $code, $mode, $this->repository, $preserve_locale );

		if ( ! $result['success'] ) {
			return $this->error( 'apply_failed', $result['data']['message'] ?? 'Preset apply failed.', 400 );
		}

		if ( 'preview' !== $mode ) {
			AuditLogger::log(
				'settings.preset_applied',
				[
					'preset' => strtoupper( sanitize_key( $code ) ),
					'mode'   => $mode,
				]
			);
		}

		return $this->success( $result['data'] );
	}

	/**
	 * Returns a privacy-safe diagnostic snapshot.
	 *
	 * @param WP_REST_Request $request
	 */
	public function get_diagnostics( WP_REST_Request $request ): WP_REST_Response {
		global $wp_version;
		$settings = $this->repository->get_settings();

		return $this->success(
			[
				'generated_at'       => gmdate( 'c' ),
				'plugin_version'     => defined( 'CODECLOVE_VERSION' ) ? CODECLOVE_VERSION : '1.0.0',
				'schema_version'     => defined( 'CODECLOVE_DB_VERSION' ) ? CODECLOVE_DB_VERSION : '1.0.0',
				'wordpress_version'  => $wp_version,
				'php_version'        => PHP_VERSION,
				'site_url'           => site_url(),
				'rest_url'           => rest_url( 'codeclove/v1/' ),
				'debug_logging'      => (bool) ( $settings['system']['debug_logging'] ?? false ),
				'active_preset'      => $settings['education_system']['preset'] ?? null,
				'active_preset_name' => $settings['education_system']['preset_name'] ?? null,
			]
		);
	}

	/**
	 * Clears options cache.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function clear_cache( WP_REST_Request $request ): WP_REST_Response {
		wp_cache_delete( 'codeclove_settings', 'options' );
		AuditLogger::log( 'settings.cache_cleared' );
		return $this->success( [ 'message' => 'Cache cleared successfully.' ] );
	}

	/**
	 * Returns dynamic real-time API and system health telemetry.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function get_health( WP_REST_Request $request ): WP_REST_Response {
		global $wpdb;
		$settings      = $this->repository->get_settings();
		$notifications = $settings['notifications'] ?? [];
		$db_connected  = ! empty( $wpdb->dbh ) && (bool) $wpdb->check_connection( false );

		return $this->success( [
			'status'             => 'ok',
			'db_connected'       => $db_connected,
			'php_version'        => PHP_VERSION,
			'php_memory_limit'   => ini_get( 'memory_limit' ) ?: 'Unknown',
			'max_upload_size'    => size_format( wp_max_upload_size() ),
			'mail_driver'        => strtoupper( (string) ( $notifications['mail_driver'] ?? 'wp_mail' ) ),
			'active_preset'      => $settings['education_system']['preset'] ?? 'IN',
			'active_preset_name' => $settings['education_system']['preset_name'] ?? 'India',
			'server_time'        => current_time( 'mysql', true ),
		] );
	}

	/**
	 * Returns live counts of soft-deleted records across modules.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function get_trash_stats( WP_REST_Request $request ): WP_REST_Response {
		global $wpdb;

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$student_trash = (int) $wpdb->get_var(
			$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE deleted_at IS NOT NULL', Schema::students() )
		);
		$staff_trash = (int) $wpdb->get_var(
			$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE deleted_at IS NOT NULL', Schema::staff_members() )
		);
		$invoice_trash = (int) $wpdb->get_var(
			$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE deleted_at IS NOT NULL', Schema::invoices() )
		);
		$app_trash = (int) $wpdb->get_var(
			$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE deleted_at IS NOT NULL', Schema::applications() )
		);
		// phpcs:enable

		return $this->success( [
			'students' => $student_trash,
			'staff'    => $staff_trash,
			'invoices' => $invoice_trash,
			'apps'     => $app_trash,
			'total'    => $student_trash + $staff_trash + $invoice_trash + $app_trash,
		] );
	}

	/**
	 * Permanently purges all soft-deleted records and cleans related orphans.
	 *
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function purge_trash( WP_REST_Request $request ): WP_REST_Response {
		global $wpdb;

		// 1. Purge students via StudentsService cascading force delete
		$students_service = new \CodeClove\Modules\Students\StudentsService();
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$student_ids = $wpdb->get_col(
			$wpdb->prepare( 'SELECT id FROM %i WHERE deleted_at IS NOT NULL', Schema::students() )
		);
		$purged_students = 0;
		foreach ( $student_ids as $sid ) {
			$res = $students_service->db_force_delete_student( (int) $sid );
			if ( ! is_wp_error( $res ) && $res ) {
				$purged_students++;
			}
		}

		// 2. Purge soft-deleted staff members
		$staff_ids = $wpdb->get_col(
			$wpdb->prepare( 'SELECT id FROM %i WHERE deleted_at IS NOT NULL', Schema::staff_members() )
		);
		$purged_staff = count( $staff_ids );
		if ( ! empty( $staff_ids ) ) {
			$st_placeholders = implode( ',', array_fill( 0, $purged_staff, '%d' ) );
			// phpcs:disable WordPress.DB.PreparedSQL.NotPrepared
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::staff_attendance() . " WHERE staff_member_id IN ($st_placeholders)", ...$staff_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::staff_members() . " WHERE id IN ($st_placeholders)", ...$staff_ids ) );
			// phpcs:enable
		}

		// 3. Purge soft-deleted invoices (draft/cancelled/void)
		$invoice_ids = $wpdb->get_col(
			$wpdb->prepare( 'SELECT id FROM %i WHERE deleted_at IS NOT NULL', Schema::invoices() )
		);
		$purged_invoices = 0;
		if ( ! empty( $invoice_ids ) ) {
			$in_placeholders = implode( ',', array_fill( 0, count( $invoice_ids ), '%d' ) );
			// phpcs:disable WordPress.DB.PreparedSQL.NotPrepared
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::line_items() . " WHERE invoice_id IN ($in_placeholders)", ...$invoice_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::payments() . " WHERE invoice_id IN ($in_placeholders)", ...$invoice_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::invoices() . " WHERE id IN ($in_placeholders)", ...$invoice_ids ) );
			// phpcs:enable
			$purged_invoices = count( $invoice_ids );
		}

		// 4. Purge soft-deleted admission applications
		$app_ids = $wpdb->get_col(
			$wpdb->prepare( 'SELECT id FROM %i WHERE deleted_at IS NOT NULL', Schema::applications() )
		);
		$purged_apps = count( $app_ids );
		if ( ! empty( $app_ids ) ) {
			$a_placeholders = implode( ',', array_fill( 0, $purged_apps, '%d' ) );
			// phpcs:disable WordPress.DB.PreparedSQL.NotPrepared
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::app_documents() . " WHERE application_id IN ($a_placeholders)", ...$app_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::app_notes() . " WHERE application_id IN ($a_placeholders)", ...$app_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::app_events() . " WHERE application_id IN ($a_placeholders)", ...$app_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::applications() . " WHERE id IN ($a_placeholders)", ...$app_ids ) );
			// phpcs:enable
		}

		$total = $purged_students + $purged_staff + $purged_invoices + $purged_apps;

		AuditLogger::log( 'system.trash_purged', [ 'total_purged' => $total ] );

		return $this->success( [
			'purged_students' => $purged_students,
			'purged_staff'    => $purged_staff,
			'purged_invoices' => $purged_invoices,
			'purged_apps'     => $purged_apps,
			'total_purged'    => $total,
			'message'         => sprintf(
				/* translators: %d: number of records */
				__( 'Successfully purged %d records from the database.', 'codeclove-school-management' ),
				$total
			),
		] );
	}

	/**
	 * Returns sanitized system diagnostics.
	 * @param WP_REST_Request $request
	 * @return WP_REST_Response
	 */
	public function get_system_diagnostics( WP_REST_Request $request ): WP_REST_Response {
		$report   = $this->report_service->get_sanitized_report();
		$markdown = $this->report_service->format_markdown_report( $report );

		return $this->success( [
			'report'   => $report,
			'markdown' => $markdown,
		] );
	}

	/**
	 * Returns overview state for all shortcode pages and selectable WordPress pages.
	 */
	public function get_shortcode_pages( WP_REST_Request $request ): WP_REST_Response {
		return $this->success( $this->pages_service->get_overview() );
	}

	/**
	 * Searches selectable WordPress pages for large sites.
	 */
	public function search_shortcode_pages( WP_REST_Request $request ): WP_REST_Response {
		$search = sanitize_text_field( (string) ( $request->get_param( 'search' ) ?? '' ) );
		return $this->success( [
			'pages' => $this->pages_service->search_pages( $search ),
		] );
	}

	/**
	 * Creates one or all missing WordPress pages for CodeClove shortcodes.
	 */
	public function create_shortcode_pages( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$params = $request->get_json_params();
		if ( [] === $params || array_is_list( $params ) ) {
			$params = [];
		}

		$key    = sanitize_key( (string) ( $params['key'] ?? 'all' ) );
		$status = sanitize_key( (string) ( $params['status'] ?? 'publish' ) );
		$keys   = isset( $params['keys'] ) && is_array( $params['keys'] ) ? $params['keys'] : null;

		if ( is_array( $keys ) ) {
			$result = $this->pages_service->create_missing_pages( $status, $keys );
			if ( is_wp_error( $result ) ) {
				return $result;
			}

			AuditLogger::log(
				'settings.pages_created',
				[
					'mode'          => 'bulk',
					'created_count' => $result['created_count'] ?? 0,
					'adopted_count' => $result['adopted_count'] ?? 0,
				]
			);

			return $this->success( $result );
		}

		if ( 'all' === $key || '' === $key ) {
			$result = $this->pages_service->create_missing_pages( $status );
			if ( is_wp_error( $result ) ) {
				return $result;
			}

			AuditLogger::log(
				'settings.pages_created',
				[
					'mode'          => 'bulk',
					'created_count' => $result['created_count'] ?? 0,
					'adopted_count' => $result['adopted_count'] ?? 0,
				]
			);

			return $this->success( $result );
		}

		$result = $this->pages_service->create_page( $key, $params );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		AuditLogger::log(
			'settings.pages_created',
			[
				'mode'    => 'single',
				'key'     => $key,
				'action'  => $result['action'] ?? 'created',
				'page_id' => $result['page_id'] ?? 0,
			]
		);

		return $this->success( $result );
	}

	/**
	 * Updates a shortcode page mapping or underlying WordPress page properties.
	 */
	public function update_shortcode_page( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$key    = sanitize_key( (string) $request->get_param( 'key' ) );
		$params = $request->get_json_params();
		if ( [] === $params || array_is_list( $params ) ) {
			return $this->error( 'invalid_body', __( 'Request body must be a JSON object.', 'codeclove-school-management' ), 400 );
		}

		$result = $this->pages_service->update_page_mapping( $key, $params );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		AuditLogger::log(
			'settings.page_updated',
			[
				'key'    => $key,
				'action' => $result['action'] ?? '',
			]
		);

		return $this->success( $result );
	}


	/**
	 * Returns changed top-level setting sections without logging sensitive values.
	 *
	 * @param array $before Previous settings.
	 * @param array $after  Updated settings.
	 * @return string[]
	 */
	private function changed_sections( array $before, array $after ): array {
		$changed = [];
		foreach ( $after as $section => $value ) {
			if ( in_array( $section, [ 'schema_version', 'plugin_version' ], true ) ) {
				continue;
			}
			if ( ! array_key_exists( $section, $before ) || $before[ $section ] !== $value ) {
				$changed[] = (string) $section;
			}
		}

		return $changed;
	}

	/**
	 * Checks CodeClove settings permission plus the required WordPress page capability.
	 */
	private function can_manage_wp_pages( WP_REST_Request $request, string $wp_cap ): bool|WP_Error {
		if ( ! $this->can( 'settings.manage', $request ) ) {
			return false;
		}
		if ( ! current_user_can( $wp_cap ) ) {
			return new WP_Error(
				'codeclove_wp_page_cap_required',
				__( 'WordPress page permissions are required to manage site pages.', 'codeclove-school-management' ),
				[ 'status' => 403 ]
			);
		}
		return true;
	}

	/**
	 * Allows any logged-in user to retrieve general settings.
	 *
	 * @param WP_REST_Request $request
	 * @return bool
	 */
	public function check_read_auth( WP_REST_Request $request ): bool {
		if ( ! is_user_logged_in() ) {
			return false;
		}
		if ( ! apply_filters( 'codeclove_settings_auth', true, $request ) ) {
			return false;
		}
		// Security: CSRF Nonce Verification for Cookie-Authenticated Requests (Defense-in-depth).
		if ( ! $this->verify_nonce( $request ) ) {
			return false;
		}

		return true;
	}
}
