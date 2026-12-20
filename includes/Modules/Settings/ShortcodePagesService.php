<?php
/**
 * Shortcode Pages Service.
 *
 * Manages automated provisioning, discovery, linking, slug editing,
 * lifecycle recovery, and diagnostics for WordPress pages hosting
 * CodeClove's public shortcodes.
 *
 * @package CodeClove\Modules\Settings
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use WP_Error;
use WP_Post;

/**
 * Class ShortcodePagesService
 */
final class ShortcodePagesService {

	private const META_KEY = '_codeclove_shortcode_key';

	private const RESERVED_SLUGS = [
		'wp-admin',
		'wp-login',
		'wp-login-php',
		'wp-content',
		'wp-includes',
		'wp-json',
		'feed',
		'rdf',
		'rss',
		'rss2',
		'atom',
		'comments',
		'embed',
		'xmlrpc',
	];

	private SettingsRepository $repository;

	/**
	 * Constructor.
	 */
	public function __construct( ?SettingsRepository $repository = null ) {
		$this->repository = $repository ?? new SettingsRepository();
	}

	/**
	 * Canonical definitions for all public CodeClove shortcode pages.
	 *
	 * @return array<string, array<string, string>>
	 */
	public static function get_definitions(): array {
		$definitions = [
			'portal'                   => [
				'key'           => 'portal',
				'section'       => 'portal',
				'shortcode'     => 'codeclove_portal',
				'code'          => '[codeclove_portal]',
				'label'         => __( 'Student & Parent Portal', 'codeclove-school-management' ),
				'description'   => __( 'Self-service portal for dashboards, attendance, schedules, and receipts.', 'codeclove-school-management' ),
				'default_title' => __( 'Student & Parent Portal', 'codeclove-school-management' ),
				'default_slug'  => 'student-portal',
				'state_label'   => __( 'CodeClove Portal', 'codeclove-school-management' ),
				'feature_flag'  => '',
			],
			'inquiry_form'             => [
				'key'           => 'inquiry_form',
				'section'       => 'admissions',
				'shortcode'     => 'codeclove_inquiry_form',
				'code'          => '[codeclove_inquiry_form]',
				'label'         => __( 'Admission Inquiry Form', 'codeclove-school-management' ),
				'description'   => __( 'Short inquiry form for prospective families.', 'codeclove-school-management' ),
				'default_title' => __( 'Admission Inquiry', 'codeclove-school-management' ),
				'default_slug'  => 'admission-inquiry',
				'state_label'   => __( 'CodeClove Admission Inquiry', 'codeclove-school-management' ),
				'feature_flag'  => 'admissions.enable_public_form',
			],
			'admission_form'           => [
				'key'           => 'admission_form',
				'section'       => 'admissions',
				'shortcode'     => 'codeclove_admission_form',
				'code'          => '[codeclove_admission_form]',
				'label'         => __( 'Admission Application Form', 'codeclove-school-management' ),
				'description'   => __( 'Full online student admission application form.', 'codeclove-school-management' ),
				'default_title' => __( 'Admission Application', 'codeclove-school-management' ),
				'default_slug'  => 'admission-application',
				'state_label'   => __( 'CodeClove Admission Form', 'codeclove-school-management' ),
				'feature_flag'  => 'admissions.enable_public_form',
			],
			'application_status'       => [
				'key'           => 'application_status',
				'section'       => 'admissions',
				'shortcode'     => 'codeclove_application_status',
				'code'          => '[codeclove_application_status]',
				'label'         => __( 'Student Application Status', 'codeclove-school-management' ),
				'description'   => __( 'Public status tracker using reference number and date of birth.', 'codeclove-school-management' ),
				'default_title' => __( 'Application Status', 'codeclove-school-management' ),
				'default_slug'  => 'application-status',
				'state_label'   => __( 'CodeClove Application Status', 'codeclove-school-management' ),
				'feature_flag'  => 'admissions.enable_status_lookup',
			],
			'staff_application_form'   => [
				'key'           => 'staff_application_form',
				'section'       => 'careers',
				'shortcode'     => 'codeclove_staff_application_form',
				'code'          => '[codeclove_staff_application_form]',
				'label'         => __( 'Staff Application Form', 'codeclove-school-management' ),
				'description'   => __( 'Online job application for teaching and staff roles.', 'codeclove-school-management' ),
				'default_title' => __( 'Careers & Staff Application', 'codeclove-school-management' ),
				'default_slug'  => 'staff-application',
				'state_label'   => __( 'CodeClove Careers Form', 'codeclove-school-management' ),
				'feature_flag'  => 'staff_onboarding.enable_form',
			],
			'staff_application_status' => [
				'key'           => 'staff_application_status',
				'section'       => 'careers',
				'shortcode'     => 'codeclove_staff_application_status',
				'code'          => '[codeclove_staff_application_status]',
				'label'         => __( 'Staff Application Status', 'codeclove-school-management' ),
				'description'   => __( 'Candidate status lookup using reference number and email.', 'codeclove-school-management' ),
				'default_title' => __( 'Staff Application Status', 'codeclove-school-management' ),
				'default_slug'  => 'staff-application-status',
				'state_label'   => __( 'CodeClove Staff Status Lookup', 'codeclove-school-management' ),
				'feature_flag'  => 'staff_onboarding.enable_status_lookup',
			],
		];

		return (array) apply_filters( 'codeclove_shortcode_page_definitions', $definitions );
	}

	/**
	 * Finds an existing page matching the shortcode tag or meta key.
	 */
	public static function find_matching_page(
		string $key,
		string $shortcode,
		bool $trashed_only = false,
		bool $published_only = false
	): ?WP_Post {
		global $wpdb;
		if ( ! isset( $wpdb->posts, $wpdb->postmeta ) ) {
			return null;
		}

		if ( $trashed_only ) {
			$status_clause = "p.post_status = 'trash'";
		} elseif ( $published_only ) {
			$status_clause = "p.post_status = 'publish'";
		} else {
			$status_clause = "p.post_status IN ('publish', 'private', 'draft', 'pending', 'future')";
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT p.ID, p.post_content, pm.meta_value
				 FROM {$wpdb->posts} p
				 LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = %s AND pm.meta_value = %s)
				 WHERE p.post_type = 'page'
				   AND {$status_clause}
				   AND (pm.meta_value = %s OR p.post_content LIKE %s)
				 ORDER BY (p.post_status = 'publish') DESC, (pm.meta_value IS NOT NULL) DESC, p.ID ASC
				 LIMIT 15",
				self::META_KEY,
				$key,
				$key,
				'%[' . $wpdb->esc_like( $shortcode ) . '%'
			)
		);

		if ( ! is_array( $rows ) ) {
			return null;
		}

		foreach ( $rows as $row ) {
			$has_meta = (string) ( $row->meta_value ?? '' ) === $key;
			$has_tag  = has_shortcode( (string) ( $row->post_content ?? '' ), $shortcode );
			if ( $has_meta || $has_tag ) {
				$post = get_post( (int) $row->ID );
				if ( $post instanceof WP_Post ) {
					return $post;
				}
			}
		}

		return null;
	}

	/**
	 * Returns complete overview state for all shortcode pages plus selectable WP pages.
	 *
	 * @return array<string, mixed>
	 */
	public function get_overview(): array {
		$settings    = $this->repository->get_settings();
		$pages_map   = is_array( $settings['pages'] ?? null ) ? $settings['pages'] : [];
		$definitions = self::get_definitions();

		$items            = [];
		$configured_count = 0;
		$published_count  = 0;
		$missing_count    = 0;
		$include_ids      = [];

		foreach ( $definitions as $key => $def ) {
			$configured_id = (int) ( $pages_map[ $key ] ?? 0 );
			$item          = $this->build_item_state( $def, $configured_id, $settings );
			$items[]       = $item;

			if ( null !== $item['linked_page'] ) {
				$linked_id = (int) $item['linked_page']['id'];
				if ( 'trash' !== $item['linked_page']['status'] ) {
					$configured_count++;
					$include_ids[] = $linked_id;
				} else {
					$missing_count++;
				}
				if ( 'publish' === $item['linked_page']['status'] ) {
					$published_count++;
				}
			} else {
				$missing_count++;
			}

			if ( null !== $item['discovered_page'] ) {
				$include_ids[] = (int) $item['discovered_page']['id'];
			}
		}

		$page_list = $this->get_selectable_pages( '', $include_ids );

		return [
			'items'            => $items,
			'pages'            => $page_list['pages'],
			'total_wp_pages'   => $page_list['total'],
			'has_more_pages'   => $page_list['total'] > count( $page_list['pages'] ),
			'pages_map'        => $this->normalize_pages_map( $pages_map ),
			'portal_url'       => function_exists( 'codeclove_get_portal_url' ) ? codeclove_get_portal_url() : home_url( '/student-portal/' ),
			'can_publish'      => current_user_can( 'publish_pages' ),
			'can_edit_pages'   => current_user_can( 'edit_pages' ),
			'can_manage_pages' => current_user_can( 'publish_pages' ) && current_user_can( 'edit_pages' ),
			'summary'          => [
				'total'      => count( $definitions ),
				'configured' => $configured_count,
				'published'  => $published_count,
				'missing'    => $missing_count,
			],
		];
	}

	/**
	 * Searches existing WordPress pages for large sites (>200 pages).
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public function search_pages( string $search = '' ): array {
		return $this->get_selectable_pages( $search, [] )['pages'];
	}

	/**
	 * Creates or adopts a single shortcode page.
	 *
	 * @param string               $key     Shortcode page key.
	 * @param array<string, mixed> $options Creation options.
	 * @return array<string, mixed>|WP_Error
	 */
	public function create_page( string $key, array $options = [] ): array|WP_Error {
		$definitions = self::get_definitions();
		if ( ! isset( $definitions[ $key ] ) ) {
			return new WP_Error( 'invalid_page_key', __( 'Unknown shortcode page key.', 'codeclove-school-management' ), [ 'status' => 400 ] );
		}

		if ( ! current_user_can( 'publish_pages' ) ) {
			return new WP_Error(
				'forbidden',
				__( 'WordPress page creation permission is required.', 'codeclove-school-management' ),
				[ 'status' => 403 ]
			);
		}

		$def            = $definitions[ $key ];
		$desired_status = in_array( (string) ( $options['status'] ?? 'publish' ), [ 'publish', 'draft' ], true )
			? (string) ( $options['status'] ?? 'publish' )
			: 'publish';
		$adopt_existing = array_key_exists( 'adopt_existing', $options ) ? (bool) $options['adopt_existing'] : true;
		$force_new      = ! empty( $options['force_new'] );
		$custom_slug    = isset( $options['slug'] ) ? sanitize_title( (string) $options['slug'] ) : '';
		$custom_title   = isset( $options['title'] ) ? sanitize_text_field( (string) $options['title'] ) : '';

		$settings      = $this->repository->get_settings();
		$configured_id = (int) ( $settings['pages'][ $key ] ?? 0 );

		// 1. Reuse existing valid linked page.
		if ( ! $force_new && $configured_id > 0 ) {
			$existing = get_post( $configured_id );
			if ( $existing instanceof WP_Post && 'page' === $existing->post_type && 'trash' !== $existing->post_status ) {
				$this->sync_shortcode_meta( $existing->ID, $key );
				return [
					'action'   => 'already_linked',
					'page_id'  => $existing->ID,
					'overview' => $this->get_overview(),
				];
			}
		}

		// 2. Adopt unlinked page already containing this shortcode.
		if ( ! $force_new && $adopt_existing ) {
			$discovered = self::find_matching_page( $key, $def['shortcode'], false );
			if ( $discovered instanceof WP_Post ) {
				$this->save_page_mapping( $key, $discovered->ID );
				$this->sync_shortcode_meta( $discovered->ID, $key );
				return [
					'action'   => 'adopted_existing',
					'page_id'  => $discovered->ID,
					'overview' => $this->get_overview(),
				];
			}
		}

		$target_slug  = '' !== $custom_slug ? $custom_slug : $def['default_slug'];
		$target_title = '' !== $custom_title ? $custom_title : $def['default_title'];

		if ( '' !== $custom_slug ) {
			$slug_check = $this->validate_slug_for_page( $target_slug, 0, 0 );
			if ( is_wp_error( $slug_check ) ) {
				return $slug_check;
			}
		}

		$inserted = wp_insert_post(
			[
				'post_title'     => $target_title,
				'post_name'      => $target_slug,
				'post_content'   => $this->format_shortcode_block( $def['code'] ),
				'post_status'    => $desired_status,
				'post_type'      => 'page',
				'post_author'    => get_current_user_id(),
				'comment_status' => 'closed',
				'ping_status'    => 'closed',
			],
			true
		);

		if ( is_wp_error( $inserted ) ) {
			return new WP_Error( 'page_create_failed', $inserted->get_error_message(), [ 'status' => 500 ] );
		}

		$page_id = (int) $inserted;
		$this->save_page_mapping( $key, $page_id );
		$this->sync_shortcode_meta( $page_id, $key );

		$created_post  = get_post( $page_id );
		$slug_suffixed = $created_post instanceof WP_Post && $created_post->post_name !== $target_slug;

		return [
			'action'        => 'created',
			'page_id'       => $page_id,
			'slug_suffixed' => $slug_suffixed,
			'overview'      => $this->get_overview(),
		];
	}

	/**
	 * Creates or adopts all missing shortcode pages (or a selected subset) in one operation.
	 *
	 * @param string             $status Desired post status ('publish' or 'draft').
	 * @param array<int, string>|null $keys Optional subset of shortcode page keys to create.
	 * @return array<string, mixed>|WP_Error
	 */
	public function create_missing_pages( string $status = 'publish', ?array $keys = null ): array|WP_Error {
		if ( ! current_user_can( 'publish_pages' ) ) {
			return new WP_Error(
				'forbidden',
				__( 'WordPress page creation permission is required.', 'codeclove-school-management' ),
				[ 'status' => 403 ]
			);
		}

		$desired_status = in_array( $status, [ 'publish', 'draft' ], true ) ? $status : 'publish';
		$all_keys       = array_keys( self::get_definitions() );
		$target_keys    = $all_keys;
		if ( is_array( $keys ) ) {
			$sanitized   = array_map( 'sanitize_key', $keys );
			$target_keys = array_values( array_intersect( $all_keys, $sanitized ) );
		}

		$results = [];
		$counts  = [
			'created' => 0,
			'adopted' => 0,
			'skipped' => 0,
		];

		foreach ( $target_keys as $key ) {
			$res = $this->create_page(
				$key,
				[
					'status'         => $desired_status,
					'adopt_existing' => true,
					'force_new'      => false,
				]
			);

			if ( is_wp_error( $res ) ) {
				return $res;
			}

			$action          = (string) ( $res['action'] ?? 'already_linked' );
			$results[ $key ] = [
				'action'        => $action,
				'page_id'       => (int) ( $res['page_id'] ?? 0 ),
				'slug_suffixed' => (bool) ( $res['slug_suffixed'] ?? false ),
			];

			if ( 'created' === $action ) {
				$counts['created']++;
			} elseif ( 'adopted_existing' === $action ) {
				$counts['adopted']++;
			} else {
				$counts['skipped']++;
			}
		}

		return [
			'results'       => $results,
			'created_count' => $counts['created'],
			'adopted_count' => $counts['adopted'],
			'skipped_count' => $counts['skipped'],
			'overview'      => $this->get_overview(),
		];
	}

	/**
	 * Updates a single shortcode page mapping or underlying WordPress page.
	 *
	 * @param string               $key     Shortcode page key.
	 * @param array<string, mixed> $payload Action parameters.
	 * @return array<string, mixed>|WP_Error
	 */
	public function update_page_mapping( string $key, array $payload ): array|WP_Error {
		$definitions = self::get_definitions();
		if ( ! isset( $definitions[ $key ] ) ) {
			return new WP_Error( 'invalid_page_key', __( 'Unknown shortcode page key.', 'codeclove-school-management' ), [ 'status' => 400 ] );
		}

		if ( ! current_user_can( 'edit_pages' ) ) {
			return new WP_Error(
				'forbidden',
				__( 'WordPress page editing permission is required.', 'codeclove-school-management' ),
				[ 'status' => 403 ]
			);
		}

		$def      = $definitions[ $key ];
		$action   = sanitize_key( (string) ( $payload['action'] ?? '' ) );
		$settings = $this->repository->get_settings();
		$old_id   = (int) ( $settings['pages'][ $key ] ?? 0 );

		switch ( $action ) {
			case 'link':
				$target_id = (int) ( $payload['page_id'] ?? 0 );
				if ( $target_id <= 0 ) {
					return $this->update_page_mapping( $key, [ 'action' => 'unlink' ] );
				}

				$post = get_post( $target_id );
				if ( ! $post instanceof WP_Post || 'page' !== $post->post_type || 'trash' === $post->post_status ) {
					return new WP_Error( 'invalid_page', __( 'Selected item is not an active WordPress page.', 'codeclove-school-management' ), [ 'status' => 400 ] );
				}

				if ( $old_id > 0 && $old_id !== $target_id ) {
					$this->remove_shortcode_meta( $old_id, $key );
				}

				$this->save_page_mapping( $key, $target_id );
				$this->sync_shortcode_meta( $target_id, $key );
				break;

			case 'unlink':
				if ( $old_id > 0 ) {
					$this->remove_shortcode_meta( $old_id, $key );
				}
				$this->save_page_mapping( $key, 0 );
				break;

			case 'update_slug':
				$post = $this->require_linked_active_page( $old_id );
				if ( is_wp_error( $post ) ) {
					return $post;
				}

				$validated = $this->validate_slug_for_page( (string) ( $payload['slug'] ?? '' ), $post->ID, (int) $post->post_parent );
				if ( is_wp_error( $validated ) ) {
					return $validated;
				}

				$update_args = [
					'ID'        => $post->ID,
					'post_name' => $validated,
				];
				if ( isset( $payload['title'] ) && '' !== trim( (string) $payload['title'] ) ) {
					$update_args['post_title'] = sanitize_text_field( (string) $payload['title'] );
				}

				$res = $this->apply_post_update( $update_args, 'page_update_failed' );
				if ( is_wp_error( $res ) ) {
					return $res;
				}
				break;

			case 'publish':
				$post = $this->require_linked_active_page( $old_id );
				if ( is_wp_error( $post ) ) {
					return $post;
				}
				if ( ! current_user_can( 'publish_pages' ) ) {
					return new WP_Error( 'forbidden', __( 'You do not have permission to publish pages.', 'codeclove-school-management' ), [ 'status' => 403 ] );
				}

				$res = $this->apply_post_update(
					[
						'ID'          => $post->ID,
						'post_status' => 'publish',
					],
					'publish_failed'
				);
				if ( is_wp_error( $res ) ) {
					return $res;
				}
				break;

			case 'restore':
				$target_id = (int) ( $payload['page_id'] ?? $old_id );
				$post      = $target_id > 0 ? get_post( $target_id ) : null;
				if ( ! $post instanceof WP_Post || 'page' !== $post->post_type ) {
					return new WP_Error( 'page_not_found', __( 'Page not found.', 'codeclove-school-management' ), [ 'status' => 404 ] );
				}
				if ( ! current_user_can( 'delete_post', $post->ID ) && ! current_user_can( 'edit_post', $post->ID ) ) {
					return new WP_Error( 'forbidden', __( 'You do not have permission to restore this page.', 'codeclove-school-management' ), [ 'status' => 403 ] );
				}
				if ( 'trash' === $post->post_status && ! wp_untrash_post( $post->ID ) ) {
					return new WP_Error( 'restore_failed', __( 'Failed to restore page from Trash.', 'codeclove-school-management' ), [ 'status' => 500 ] );
				}

				if ( 'publish' === (string) ( $payload['status'] ?? 'publish' ) && current_user_can( 'publish_pages' ) ) {
					wp_update_post( [ 'ID' => $post->ID, 'post_status' => 'publish' ] );
				}

				$this->save_page_mapping( $key, $post->ID );
				$this->sync_shortcode_meta( $post->ID, $key );
				clean_post_cache( $post->ID );
				break;

			case 'append_shortcode':
				$post = $this->require_linked_active_page( $old_id );
				if ( is_wp_error( $post ) ) {
					return $post;
				}
				if ( ! has_shortcode( $post->post_content, $def['shortcode'] ) ) {
					$block       = $this->format_shortcode_block( $def['code'] );
					$new_content = '' === trim( $post->post_content )
						? $block
						: rtrim( $post->post_content ) . "\n\n" . $block;

					$res = $this->apply_post_update(
						[
							'ID'           => $post->ID,
							'post_content' => $new_content,
						],
						'append_failed'
					);
					if ( is_wp_error( $res ) ) {
						return $res;
					}
				}
				break;

			default:
				return new WP_Error( 'invalid_action', __( 'Unsupported page action.', 'codeclove-school-management' ), [ 'status' => 400 ] );
		}

		return [
			'action'   => $action,
			'overview' => $this->get_overview(),
		];
	}

	/**
	 * Validates that a linked page exists, is active, and is editable by current user.
	 */
	private function require_linked_active_page( int $page_id ): WP_Post|WP_Error {
		if ( $page_id <= 0 ) {
			return new WP_Error( 'page_not_linked', __( 'No page is currently linked.', 'codeclove-school-management' ), [ 'status' => 400 ] );
		}

		$post = get_post( $page_id );
		if ( ! $post instanceof WP_Post || 'page' !== $post->post_type || 'trash' === $post->post_status ) {
			return new WP_Error( 'page_not_found', __( 'Linked page does not exist or is in Trash.', 'codeclove-school-management' ), [ 'status' => 404 ] );
		}

		if ( ! current_user_can( 'edit_post', $post->ID ) ) {
			return new WP_Error( 'forbidden', __( 'You do not have permission to edit this page.', 'codeclove-school-management' ), [ 'status' => 403 ] );
		}

		return $post;
	}

	/**
	 * Updates a WordPress post and refreshes its cache.
	 *
	 * @param array<string, mixed> $args Post update arguments.
	 */
	private function apply_post_update( array $args, string $error_code ): true|WP_Error {
		$updated = wp_update_post( $args, true );
		if ( is_wp_error( $updated ) ) {
			return new WP_Error( $error_code, $updated->get_error_message(), [ 'status' => 500 ] );
		}
		clean_post_cache( (int) $args['ID'] );
		return true;
	}

	/**
	 * Wraps a shortcode in Gutenberg Shortcode block comments.
	 */
	private function format_shortcode_block( string $code ): string {
		return "<!-- wp:shortcode -->\n{$code}\n<!-- /wp:shortcode -->";
	}

	/**
	 * Builds the full state payload for a single shortcode entry.
	 *
	 * @param array<string, string> $def           Shortcode definition.
	 * @param int                   $configured_id Saved page ID from settings.
	 * @param array<string, mixed>  $settings      Full settings array.
	 * @return array<string, mixed>
	 */
	private function build_item_state( array $def, int $configured_id, array $settings ): array {
		$key          = $def['key'];
		$shortcode    = $def['shortcode'];
		$linked_post  = $configured_id > 0 ? get_post( $configured_id ) : null;
		$linked_valid = $linked_post instanceof WP_Post && 'page' === $linked_post->post_type;

		$linked_page     = null;
		$discovered_page = null;
		$trashed_page    = null;
		$warnings        = [];

		if ( $linked_valid ) {
			$linked_page = $this->serialize_page( $linked_post, $shortcode, $warnings );
			if ( 'trash' === $linked_post->post_status ) {
				$trashed_page = $this->serialize_page_summary( $linked_post );
			}
		} else {
			$discovered = self::find_matching_page( $key, $shortcode, false );
			if ( $discovered instanceof WP_Post ) {
				$discovered_page = $this->serialize_page_summary( $discovered );
			}

			$trashed = self::find_matching_page( $key, $shortcode, true );
			if ( $trashed instanceof WP_Post ) {
				$trashed_page = $this->serialize_page_summary( $trashed );
			}
		}

		$feature_enabled = $this->is_feature_enabled( $def['feature_flag'], $settings );
		if ( ! $feature_enabled ) {
			$warnings[] = [
				'code'    => 'feature_disabled',
				'message' => 'admissions' === $def['section']
					? __( 'Disabled in Admissions settings.', 'codeclove-school-management' )
					: __( 'Disabled in Staff Onboarding settings.', 'codeclove-school-management' ),
				'tab'     => 'admissions' === $def['section'] ? 'admissions' : 'staff',
			];
		}

		return [
			'key'             => $key,
			'section'         => $def['section'],
			'shortcode'       => $shortcode,
			'code'            => $def['code'],
			'label'           => $def['label'],
			'description'     => $def['description'],
			'default_title'   => $def['default_title'],
			'default_slug'    => $def['default_slug'],
			'feature_enabled' => $feature_enabled,
			'linked_page'     => $linked_page,
			'discovered_page' => $discovered_page,
			'trashed_page'    => $trashed_page,
			'warnings'        => $warnings,
		];
	}

	/**
	 * Serializes a linked WordPress page and evaluates content/visibility warnings.
	 *
	 * @param WP_Post                           $post      WordPress page post object.
	 * @param string                            $shortcode Shortcode tag without brackets.
	 * @param array<int, array<string, string>> $warnings  Collected warnings.
	 * @return array<string, mixed>
	 */
	private function serialize_page( WP_Post $post, string $shortcode, array &$warnings ): array {
		$has_code      = has_shortcode( $post->post_content, $shortcode );
		$using_builder = $this->detect_page_builder( $post->ID );
		$builder_has   = $using_builder && $this->builder_contains_shortcode( $post->ID, $shortcode );
		$front_page_id = (int) get_option( 'page_on_front', 0 );
		$posts_page_id = (int) get_option( 'page_for_posts', 0 );
		$is_front_page = $front_page_id > 0 && $post->ID === $front_page_id;
		$is_posts_page = $posts_page_id > 0 && $post->ID === $posts_page_id;
		$is_protected  = '' !== $post->post_password;
		$permalink     = get_permalink( $post->ID ) ?: '';
		$edit_url      = current_user_can( 'edit_post', $post->ID )
			? ( get_edit_post_link( $post->ID, 'raw' ) ?: admin_url( 'post.php?post=' . $post->ID . '&action=edit' ) )
			: '';

		if ( 'trash' === $post->post_status ) {
			$warnings[] = [
				'code'    => 'trashed',
				'message' => __( 'Page is in Trash.', 'codeclove-school-management' ),
			];
		} elseif ( in_array( $post->post_status, [ 'draft', 'pending', 'future' ], true ) ) {
			$warnings[] = [
				'code'    => 'not_published',
				'message' => __( 'Not published yet — hidden from visitors.', 'codeclove-school-management' ),
			];
		} elseif ( 'private' === $post->post_status ) {
			$warnings[] = [
				'code'    => 'private_page',
				'message' => __( 'Private page — hidden from logged-out visitors.', 'codeclove-school-management' ),
			];
		}

		if ( $is_protected ) {
			$warnings[] = [
				'code'    => 'password_protected',
				'message' => __( 'Password-protected in WordPress.', 'codeclove-school-management' ),
			];
		}

		if ( $is_posts_page ) {
			$warnings[] = [
				'code'    => 'posts_page_conflict',
				'message' => __( 'Assigned as WordPress Posts Page (blog archive overrides page content).', 'codeclove-school-management' ),
			];
		}

		if ( 'trash' !== $post->post_status && ! $has_code && ! $builder_has ) {
			$warnings[] = [
				'code'    => $using_builder ? 'builder_unverified' : 'missing_shortcode',
				'message' => $using_builder
					? sprintf( __( 'Page builder active — verify [%s] is embedded.', 'codeclove-school-management' ), $shortcode )
					: sprintf( __( '[%s] not found in page content.', 'codeclove-school-management' ), $shortcode ),
			];
		}

		return [
			'id'                    => $post->ID,
			'title'                 => '' !== $post->post_title ? $post->post_title : __( '(Untitled Page)', 'codeclove-school-management' ),
			'slug'                  => $post->post_name,
			'status'                => $post->post_status,
			'parent_id'             => (int) $post->post_parent,
			'permalink'             => $permalink,
			'edit_url'              => $edit_url,
			'has_shortcode'         => $has_code || $builder_has,
			'using_page_builder'    => $using_builder,
			'is_front_page'         => $is_front_page,
			'is_posts_page'         => $is_posts_page,
			'is_password_protected' => $is_protected,
		];
	}

	/**
	 * Lightweight summary for discovered or trashed page suggestions.
	 *
	 * @return array<string, mixed>
	 */
	private function serialize_page_summary( WP_Post $post ): array {
		return [
			'id'        => $post->ID,
			'title'     => '' !== $post->post_title ? $post->post_title : __( '(Untitled Page)', 'codeclove-school-management' ),
			'slug'      => $post->post_name,
			'status'    => $post->post_status,
			'permalink' => 'trash' !== $post->post_status ? ( get_permalink( $post->ID ) ?: '' ) : '',
		];
	}

	/**
	 * Validates a candidate slug against sanitization, reserved paths, and active collisions.
	 *
	 * @return string|WP_Error
	 */
	private function validate_slug_for_page( string $raw_slug, int $exclude_page_id, int $parent_id ): string|WP_Error {
		$slug = sanitize_title( trim( $raw_slug ) );
		if ( '' === $slug ) {
			return new WP_Error( 'invalid_slug', __( 'Enter a valid URL slug.', 'codeclove-school-management' ), [ 'status' => 422 ] );
		}

		if ( in_array( $slug, self::RESERVED_SLUGS, true ) ) {
			return new WP_Error(
				'reserved_slug',
				sprintf( __( 'Slug "%s" is reserved by WordPress.', 'codeclove-school-management' ), $slug ),
				[ 'status' => 422 ]
			);
		}

		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$sibling_conflict = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT ID, post_title FROM {$wpdb->posts}
				 WHERE post_type = 'page'
				   AND post_parent = %d
				   AND post_name = %s
				   AND post_status != 'trash'
				   AND ID != %d
				 LIMIT 1",
				$parent_id,
				$slug,
				$exclude_page_id
			)
		);

		if ( $sibling_conflict ) {
			$conflict_title = '' !== (string) $sibling_conflict->post_title
				? (string) $sibling_conflict->post_title
				: sprintf( '#%d', (int) $sibling_conflict->ID );

			return new WP_Error(
				'slug_conflict',
				sprintf( __( 'Slug "%1$s" is already used by "%2$s".', 'codeclove-school-management' ), $slug, $conflict_title ),
				[ 'status' => 409 ]
			);
		}

		$unique = wp_unique_post_slug( $slug, $exclude_page_id, 'publish', 'page', $parent_id );
		if ( $unique !== $slug ) {
			return new WP_Error(
				'slug_conflict',
				sprintf( __( 'Slug "%s" conflicts with an existing route or attachment.', 'codeclove-school-management' ), $slug ),
				[ 'status' => 409 ]
			);
		}

		return $slug;
	}

	/**
	 * Returns selectable WordPress pages (bounded for performance on large sites).
	 *
	 * @param string $search      Optional search string.
	 * @param int[]  $include_ids Page IDs that must always be present.
	 * @return array{pages: array<int, array<string, mixed>>, total: int}
	 */
	private function get_selectable_pages( string $search = '', array $include_ids = [] ): array {
		global $wpdb;

		$statuses = "'publish','private','draft','pending','future'";
		$limit    = 200;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$total = (int) $wpdb->get_var(
			"SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type = 'page' AND post_status IN ({$statuses})"
		);

		$search = trim( $search );
		if ( '' !== $search ) {
			$like = '%' . $wpdb->esc_like( $search ) . '%';
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT ID, post_title, post_name, post_status
					 FROM {$wpdb->posts}
					 WHERE post_type = 'page'
					   AND post_status IN ({$statuses})
					   AND (post_title LIKE %s OR post_name LIKE %s)
					 ORDER BY post_title ASC, ID ASC
					 LIMIT %d",
					$like,
					$like,
					$limit
				)
			);
		} else {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT ID, post_title, post_name, post_status
					 FROM {$wpdb->posts}
					 WHERE post_type = 'page'
					   AND post_status IN ({$statuses})
					 ORDER BY post_title ASC, ID ASC
					 LIMIT %d",
					$limit
				)
			);
		}
		$rows = is_array( $rows ) ? $rows : [];

		$by_id = [];
		foreach ( $rows as $row ) {
			$by_id[ (int) $row->ID ] = $row;
		}

		$missing_ids = array_values(
			array_filter(
				array_unique( array_map( 'intval', $include_ids ) ),
				static fn( int $id ): bool => $id > 0 && ! isset( $by_id[ $id ] )
			)
		);

		if ( '' === $search && [] !== $missing_ids ) {
			$placeholders = implode( ',', array_fill( 0, count( $missing_ids ), '%d' ) );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare
			$extra_rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT ID, post_title, post_name, post_status
					 FROM {$wpdb->posts}
					 WHERE post_type = 'page' AND post_status IN ({$statuses}) AND ID IN ({$placeholders})",
					...$missing_ids
				)
			);
			if ( is_array( $extra_rows ) ) {
				foreach ( $extra_rows as $row ) {
					$by_id[ (int) $row->ID ] = $row;
				}
			}
		}

		$pages = [];
		foreach ( $by_id as $row ) {
			$pid     = (int) $row->ID;
			$pages[] = [
				'id'        => $pid,
				'title'     => '' !== (string) $row->post_title ? (string) $row->post_title : sprintf( __( '(Untitled #%d)', 'codeclove-school-management' ), $pid ),
				'slug'      => (string) $row->post_name,
				'status'    => (string) $row->post_status,
				'permalink' => get_permalink( $pid ) ?: '',
			];
		}

		return [
			'pages' => $pages,
			'total' => $total,
		];
	}

	/**
	 * Checks whether a feature toggle referenced by a shortcode is enabled in settings.
	 *
	 * @param string               $feature_flag Dot-notation setting key.
	 * @param array<string, mixed> $settings     Consolidated settings array.
	 */
	private function is_feature_enabled( string $feature_flag, array $settings ): bool {
		if ( '' === $feature_flag ) {
			return true;
		}
		$parts = explode( '.', $feature_flag, 2 );
		if ( 2 !== count( $parts ) ) {
			return true;
		}
		[ $section, $field ] = $parts;
		if ( ! is_array( $settings[ $section ] ?? null ) || ! array_key_exists( $field, $settings[ $section ] ) ) {
			return true;
		}
		return (bool) $settings[ $section ][ $field ];
	}

	/**
	 * Detects whether a common visual page builder owns the page layout.
	 */
	private function detect_page_builder( int $post_id ): bool {
		return 'builder' === get_post_meta( $post_id, '_elementor_edit_mode', true )
			|| ! empty( get_post_meta( $post_id, '_elementor_data', true ) )
			|| 'on' === get_post_meta( $post_id, '_et_pb_use_builder', true )
			|| '1' === (string) get_post_meta( $post_id, '_fl_builder_enabled', true )
			|| ! empty( get_post_meta( $post_id, '_bricks_page_content_2', true ) );
	}

	/**
	 * Checks known builder serialized data for a shortcode tag string.
	 */
	private function builder_contains_shortcode( int $post_id, string $shortcode ): bool {
		$needle = '[' . $shortcode;
		foreach ( [ '_elementor_data', '_bricks_page_content_2' ] as $meta_key ) {
			$raw  = get_post_meta( $post_id, $meta_key, true );
			$text = is_array( $raw ) ? (string) wp_json_encode( $raw ) : (string) $raw;
			if ( '' !== $text && str_contains( $text, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Persists a single shortcode page ID inside consolidated settings.
	 */
	private function save_page_mapping( string $key, int $page_id ): void {
		$this->repository->update_settings(
			[
				'pages' => [
					$key => max( 0, $page_id ),
				],
			]
		);
	}

	/**
	 * Adds the shortcode key to postmeta without overwriting other keys on shared pages.
	 */
	private function sync_shortcode_meta( int $post_id, string $key ): void {
		$existing = get_post_meta( $post_id, self::META_KEY, false );
		if ( ! is_array( $existing ) || ! in_array( $key, $existing, true ) ) {
			add_post_meta( $post_id, self::META_KEY, $key, false );
		}
	}

	/**
	 * Removes a specific shortcode key from a page's postmeta.
	 */
	private function remove_shortcode_meta( int $post_id, string $key ): void {
		delete_post_meta( $post_id, self::META_KEY, $key );
	}

	/**
	 * Ensures pages_map contains all canonical keys as integers.
	 *
	 * @param array<string, mixed> $pages_map Raw pages array.
	 * @return array<string, int>
	 */
	private function normalize_pages_map( array $pages_map ): array {
		$normalized = [];
		foreach ( array_keys( self::get_definitions() ) as $key ) {
			$normalized[ $key ] = max( 0, (int) ( $pages_map[ $key ] ?? 0 ) );
		}
		return $normalized;
	}
}
