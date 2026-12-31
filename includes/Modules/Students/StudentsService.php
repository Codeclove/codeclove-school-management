<?php
/**
 * Students service.
 *
 * Implements business logic and validation rules for students, guardians, and enrollments.
 *
 * @package CodeClove\Modules\Students
 */

declare( strict_types=1 );


namespace CodeClove\Modules\Students;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use CodeClove\Core\Logger;
use CodeClove\Database\Schema;
use CodeClove\Database\Transaction;
use WP_Error;
use CodeClove\Shared\IdentifierService;
use CodeClove\Shared\AuditLogger;
use CodeClove\Modules\Media\DocumentService;

/**
 * Class StudentsService
 */
final class StudentsService {

	/**
	 * Gets students with filters and pagination.
	 *
	 * @param array $args
	 * @return array{students: array, total: int, trash_count: int}
	 */
	public function get_students( array $args = [] ): array {
		$students = $this->db_get_students( $args );
		$total    = $this->db_count_students( $args );

		$mapped = array_map( [ $this, 'map_student' ], $students );

		return [
			'students'    => $mapped,
			'total'       => $total,
			'trash_count' => $this->get_trash_count(),
		];
	}

	/**
	 * Returns total count of soft-deleted students in trash.
	 */
	public function get_trash_count(): int {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		return (int) $wpdb->get_var(
			$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE deleted_at IS NOT NULL', Schema::students() )
		);
	}

	/**
	 * Gets a single student profile by ID.
	 *
	 * @param int $id
	 * @return array|null
	 */
	public function get_student( int $id ): ?array {
		$student = $this->db_get_student( $id );
		return $student ? $this->map_student( $student ) : null;
	}

	/**
	 * Admits a new student record inside a database transaction.
	 *
	 * @param array $payload
	 * @return array|WP_Error
	 */
	public function create_student( array $payload ): array|WP_Error {
		$validated = $this->validate_admit_payload( $payload );
		if ( is_wp_error( $validated ) ) {
			return $validated;
		}

		return Transaction::run( function() use ( $validated ) {
			// 1. Generate unique identifiers and write student record
			$student_number   = IdentifierService::generate( 'student_number' );
			$admission_number = ! empty( $validated['admission_number'] ) ? $validated['admission_number'] : IdentifierService::generate( 'admission_number' );

			$student_data = [
				'student_number'   => $student_number,
				'admission_number' => $admission_number,
				'first_name'       => $validated['first_name'],
				'middle_name'      => $validated['middle_name'] ?? '',
				'last_name'        => $validated['last_name'],
				'date_of_birth'    => $validated['date_of_birth'] ?? null,
				'gender'           => $validated['gender'] ?? 'male',
				'admission_date'   => $validated['admission_date'] ?? null,
				'graduation_year'  => $validated['graduation_year'] ?? null,
				'address_json'     => $validated['address_json'] ?? null,
				'status'           => 'active',
				'created_at'       => current_time( 'mysql', true ),
				'updated_at'       => current_time( 'mysql', true ),
			];
			if ( isset( $validated['photo_id'] ) ) {
				$student_data['photo_id'] = $validated['photo_id'];
			}
			if ( ! empty( $validated['email'] ) ) {
				$student_data['email'] = $validated['email'];
			}
			if ( ! empty( $validated['phone'] ) ) {
				$student_data['phone'] = $validated['phone'];
			}
			if ( isset( $validated['documents'] ) ) {
				$student_data['documents_json'] = $validated['documents'];
			}

			$student_id = $this->db_create_student( $student_data );

			if ( ! $student_id ) {
				return new WP_Error( 'insert_failed', __( 'Failed to create student record.', 'codeclove-school-management' ), 500 );
			}

			// Save normalized subjects
			if ( ! empty( $validated['subject_ids'] ) && is_array( $validated['subject_ids'] ) ) {
				$this->db_update_student_subjects( $student_id, $validated['subject_ids'] );
			}

			// 2. Create or link guardians (Father & Mother)
			$this->save_student_parents( $student_id, $validated );

			// 3. Create active academic session placement/enrollment record
			$count_args = [
				'academic_session_id' => $validated['academic_session_id'],
				'academic_unit_id'    => $validated['academic_unit_id'],
			];
			if ( ! empty( $validated['academic_group_id'] ) ) {
				$count_args['academic_group_id'] = (int) $validated['academic_group_id'];
			}
			$total_enrolled = $this->db_count_students( $count_args );
			$roll_number = ! empty( $validated['roll_number'] )
				? $validated['roll_number']
				: ( ( ! is_wp_error( $r = IdentifierService::generate( 'roll_number', [
					'academic_session_id' => $validated['academic_session_id'],
					'academic_unit_id'    => $validated['academic_unit_id'],
					'academic_group_id'   => $validated['academic_group_id'] ?? null,
				] ) ) && '' !== $r )
					? $r
					: 'R' . str_pad( (string) ( $total_enrolled + 1 ), 2, '0', STR_PAD_LEFT ) );
			$enrollment_id = $this->db_create_enrollment( [
				'student_id'          => $student_id,
				'academic_session_id' => $validated['academic_session_id'],
				'academic_unit_id'    => $validated['academic_unit_id'],
				'academic_group_id'   => $validated['academic_group_id'] ?? null,
				'roll_number'         => $roll_number,
				'starts_on'           => current_time( 'mysql', true ),
				'status'              => 'active',
				'created_at'          => current_time( 'mysql', true ),
				'updated_at'          => current_time( 'mysql', true ),
			] );

			if ( ! $enrollment_id ) {
				return new WP_Error( 'insert_failed', __( 'Failed to create student enrollment.', 'codeclove-school-management' ), 500 );
			}

			return $this->get_student( $student_id );
		} );
	}

	/**
	 * Updates a student and links guardian inside a transaction.
	 *
	 * @param int   $id
	 * @param array $payload
	 * @return array|WP_Error
	 */
	public function update_student( int $id, array $payload ): array|WP_Error {
		$student = $this->db_get_student( $id );
		if ( null === $student ) {
			return new WP_Error( 'codeclove_not_found', __( 'Student not found.', 'codeclove-school-management' ), 404 );
		}

		$validated = $this->validate_update_payload( $payload, $id );
		if ( is_wp_error( $validated ) ) {
			return $validated;
		}

		return Transaction::run( function() use ( $id, $validated ) {
			// 1. Update Student Profile
			$student_data = [
				'first_name'      => $validated['first_name'],
				'middle_name'     => $validated['middle_name'] ?? '',
				'last_name'       => $validated['last_name'],
				'date_of_birth'   => $validated['date_of_birth'] ?? null,
				'gender'          => $validated['gender'] ?? 'male',
				'admission_date'  => $validated['admission_date'] ?? null,
				'graduation_year' => $validated['graduation_year'] ?? null,
				'address_json'    => $validated['address_json'] ?? null,
				'updated_at'      => current_time( 'mysql', true ),
			];
			if ( isset( $validated['admission_number'] ) && '' !== $validated['admission_number'] ) {
				$student_data['admission_number'] = $validated['admission_number'];
			}
			if ( isset( $validated['status'] ) ) {
				$student_data['status'] = $validated['status'];
			}
			if ( array_key_exists( 'photo_id', $validated ) ) {
				$student_data['photo_id'] = $validated['photo_id'];
			}
			if ( array_key_exists( 'email', $validated ) ) {
				$student_data['email'] = $validated['email'];
			}
			if ( array_key_exists( 'phone', $validated ) ) {
				$student_data['phone'] = $validated['phone'];
			}
			if ( array_key_exists( 'documents', $validated ) ) {
				$student_data['documents_json'] = $validated['documents'];
			}

			$this->db_update_student( $id, $student_data );

			// Save normalized subjects
			$this->db_update_student_subjects( $id, $validated['subject_ids'] ?? [] );

			// 2. Update Enrollment active group (Section) or level
			$active_enrollment = $this->db_get_active_enrollment( $id );
			if ( $active_enrollment ) {
				$enrollment_data = [
					'academic_unit_id'  => $validated['academic_unit_id'],
					'academic_group_id' => $validated['academic_group_id'] ?? null,
					'updated_at'        => current_time( 'mysql', true ),
				];
				$this->db_update_enrollment( (int) $active_enrollment['id'], $enrollment_data );
			}

			// 3. Save both Father and Mother details in guardians/student_guardians
			$this->save_student_parents( $id, $validated );

			return $this->get_student( $id );
		} );
	}

	/**
	 * Returns active enrollment counts grouped by group ID.
	 *
	 * @return array
	 */
	public function get_group_enrollment_counts(): array {
		$counts = $this->db_get_group_enrollment_counts();
		$map    = [];

		foreach ( $counts as $row ) {
			$map[ (int) $row['academic_group_id'] ] = (int) $row['active_count'];
		}

		return $map;
	}

	/**
	 * Returns all active guardians.
	 *
	 * @return array
	 */
	public function get_guardians(): array {
		$guardians = $this->db_get_guardians();
		return array_map( function ( $g ) {
			return [
				'id'         => (int) $g['id'],
				'first_name' => $g['first_name'],
				'last_name'  => $g['last_name'],
				'email'      => $g['email'],
				'phone'      => $g['phone'] ?: '',
				'status'     => $g['status'],
			];
		}, $guardians );
	}

	/**
	 * Creates a WordPress portal user account for a student or guardian.
	 *
	 * @param int    $entity_id   Student or Guardian ID.
	 * @param string $entity_type 'student' or 'guardian'.
	 * @param array  $data        Optional payload: username, email, password, send_email.
	 * @return array{user_id: int, username: string, email: string}|WP_Error
	 */
	public function create_portal_account( int $entity_id, string $entity_type, array $data = [] ): array|WP_Error {
		global $wpdb;

		if ( ! in_array( $entity_type, [ 'student', 'guardian' ], true ) ) {
			return new WP_Error( 'invalid_type', __( 'Invalid entity type. Must be student or guardian.', 'codeclove-school-management' ), 400 );
		}

		if ( 'student' === $entity_type ) {
			$entity = $this->db_get_student( $entity_id );
			if ( ! $entity ) {
				return new WP_Error( 'not_found', __( 'Student not found.', 'codeclove-school-management' ), 404 );
			}
			$table = Schema::students();
			$role  = 'codeclove_student';

			$first_name     = $entity['first_name'] ?? '';
			$last_name      = $entity['last_name'] ?? '';
			$existing_email = $entity['email'] ?? '';
			$default_base   = ! empty( $entity['admission_number'] )
				? $entity['admission_number']
				: ( ! empty( $entity['student_number'] ) ? $entity['student_number'] : $first_name . $last_name );
		} else {
			$entity = $this->db_get_guardian_by_id( $entity_id );
			if ( ! $entity ) {
				return new WP_Error( 'not_found', __( 'Guardian not found.', 'codeclove-school-management' ), 404 );
			}
			$table = Schema::guardians();
			$role  = 'codeclove_guardian';

			$first_name     = $entity['first_name'] ?? '';
			$last_name      = $entity['last_name'] ?? '';
			$existing_email = $entity['email'] ?? '';
			$default_base   = $first_name . $last_name;
		}

		// If user_id is already set and user exists in WP
		if ( ! empty( $entity['user_id'] ) ) {
			$existing_wp_user = get_userdata( (int) $entity['user_id'] );
			if ( $existing_wp_user ) {
				return new WP_Error(
					'account_exists',
					sprintf( 'A portal account (%s) is already linked to this %s.', $existing_wp_user->user_login, $entity_type ),
					400
				);
			}
		}

		// 1. Resolve Username
		if ( ! empty( $data['username'] ) ) {
			$username = sanitize_user( (string) $data['username'], true );
			if ( ! validate_username( $username ) ) {
				return new WP_Error( 'invalid_username', __( 'The provided username contains invalid characters.', 'codeclove-school-management' ), 400 );
			}
			if ( ( $existing_u_id = username_exists( $username ) ) ) {
				$existing_user = get_userdata( (int) $existing_u_id );
				return new WP_Error(
					'username_exists',
					__( 'This username is already registered in WordPress.', 'codeclove-school-management' ),
					[
						'status'        => 400,
						'existing_user' => $existing_user ? [
							'id'           => (int) $existing_user->ID,
							'username'     => $existing_user->user_login,
							'email'        => $existing_user->user_email,
							'display_name' => $existing_user->display_name ?: $existing_user->user_login,
						] : null,
					]
				);
			}
		} else {
			$clean_base = strtolower( preg_replace( '/[^a-zA-Z0-9_.-]/', '', (string) $default_base ) );
			if ( empty( $clean_base ) ) {
				$clean_base = $entity_type . '_' . $entity_id;
			}
			$username = $clean_base;
			$suffix   = 1;
			while ( username_exists( $username ) ) {
				$username = $clean_base . $suffix;
				$suffix++;
			}
		}

		// 2. Resolve Email
		$host = wp_parse_url( home_url(), PHP_URL_HOST ) ?: 'portal.local';
		if ( ! empty( $data['email'] ) ) {
			$email = sanitize_email( (string) $data['email'] );
			if ( ! is_email( $email ) ) {
				return new WP_Error( 'invalid_email', __( 'The provided email address is invalid.', 'codeclove-school-management' ), 400 );
			}
		} elseif ( ! empty( $existing_email ) && is_email( $existing_email ) ) {
			$email = sanitize_email( $existing_email );
		} else {
			$email = sanitize_email( "{$username}@{$host}" );
		}

		$existing_email_user_id = email_exists( $email );
		if ( $existing_email_user_id ) {
			$existing_user = get_userdata( (int) $existing_email_user_id );
			return new WP_Error(
				'email_exists',
				__( 'This email address is already in use by another WordPress user.', 'codeclove-school-management' ),
				[
					'status'        => 400,
					'existing_user' => $existing_user ? [
						'id'           => (int) $existing_user->ID,
						'username'     => $existing_user->user_login,
						'email'        => $existing_user->user_email,
						'display_name' => $existing_user->display_name ?: $existing_user->user_login,
					] : null,
				]
			);
		}

		// 3. Password
		$password = ! empty( $data['password'] ) ? (string) $data['password'] : wp_generate_password( 18, true, true );

		// 4. Create WP User
		$user_id = wp_insert_user( [
			'user_login'   => $username,
			'user_pass'    => $password,
			'user_email'   => $email,
			'first_name'   => $first_name,
			'last_name'    => $last_name,
			'display_name' => trim( "$first_name $last_name" ) ?: $username,
			'role'         => $role,
		] );

		if ( is_wp_error( $user_id ) ) {
			return $user_id;
		}

		$user = get_userdata( $user_id );
		if ( $user && ! in_array( $role, (array) $user->roles, true ) ) {
			$user->set_role( $role );
		}

		// 5. Update user_id on entity table
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$wpdb->update(
			$table,
			[
				'user_id'    => $user_id,
				'updated_at' => current_time( 'mysql', true ),
			],
			[ 'id' => $entity_id ],
			[ '%d', '%s' ],
			[ '%d' ]
		);
		// phpcs:enable

		// Also update email on record if empty
		if ( empty( $existing_email ) && ! empty( $data['email'] ) && is_email( $data['email'] ) ) {
			// phpcs:disable WordPress.DB.DirectDatabaseQuery
			$wpdb->update(
				$table,
				[ 'email' => $email ],
				[ 'id' => $entity_id ],
				[ '%s' ],
				[ '%d' ]
			);
			// phpcs:enable
		}

		// 6. Optional Notification Email
		if ( ! empty( $data['send_email'] ) && function_exists( 'wp_new_user_notification' ) ) {
			wp_new_user_notification( $user_id, null, 'user' );
		}

		Logger::info(
			sprintf( 'Created portal account user #%d (%s) for %s #%d', $user_id, $username, $entity_type, $entity_id ),
			[ 'user_id' => $user_id, 'entity_type' => $entity_type, 'entity_id' => $entity_id ]
		);

		return [
			'user_id'  => (int) $user_id,
			'username' => $username,
			'email'    => $email,
			'password' => $password,
		];
	}

	/**
	 * Unlinks a WordPress portal account from a student or guardian.
	 *
	 * @param int    $entity_id   Student or Guardian ID.
	 * @param string $entity_type 'student' or 'guardian'.
	 * @return bool|WP_Error
	 */
	public function unlink_portal_account( int $entity_id, string $entity_type ): bool|WP_Error {
		global $wpdb;

		if ( ! in_array( $entity_type, [ 'student', 'guardian' ], true ) ) {
			return new WP_Error( 'invalid_type', __( 'Invalid entity type. Must be student or guardian.', 'codeclove-school-management' ), 400 );
		}

		$table = 'student' === $entity_type ? Schema::students() : Schema::guardians();

		// Check existence
		if ( 'student' === $entity_type ) {
			$entity = $this->db_get_student( $entity_id );
		} else {
			$entity = $this->db_get_guardian_by_id( $entity_id );
		}

		if ( ! $entity ) {
			return new WP_Error( 'not_found', ucfirst( $entity_type ) . ' not found.', 404 );
		}

		// Set user_id = NULL
		$table = 'student' === $entity_type ? Schema::students() : Schema::guardians();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Portal account unlinking update.
		$wpdb->update(
			$table,
			[
				'user_id'    => null,
				'updated_at' => current_time( 'mysql', true ),
			],
			[ 'id' => $entity_id ]
		);

		Logger::info(
			sprintf( 'Unlinked portal account for %s #%d', $entity_type, $entity_id ),
			[ 'entity_type' => $entity_type, 'entity_id' => $entity_id ]
		);

		return true;
	}

	/**
	 * Links an existing WordPress user account to a student or guardian.
	 *
	 * @param int    $entity_id   Student or Guardian ID.
	 * @param string $entity_type 'student' or 'guardian'.
	 * @param int    $user_id     WordPress user ID.
	 * @return array{user_id: int, username: string, email: string, display_name: string}|WP_Error
	 */
	public function link_portal_account( int $entity_id, string $entity_type, int $user_id ): array|WP_Error {
		global $wpdb;

		if ( ! in_array( $entity_type, [ 'student', 'guardian' ], true ) ) {
			return new WP_Error( 'invalid_type', __( 'Invalid entity type. Must be student or guardian.', 'codeclove-school-management' ), 400 );
		}

		if ( $user_id <= 0 ) {
			return new WP_Error( 'invalid_user_id', __( 'Please provide a valid WordPress user.', 'codeclove-school-management' ), 400 );
		}

		$wp_user = get_userdata( $user_id );
		if ( ! $wp_user ) {
			return new WP_Error( 'user_not_found', __( 'The specified WordPress user does not exist.', 'codeclove-school-management' ), 404 );
		}

		if ( 'student' === $entity_type ) {
			$entity = $this->db_get_student( $entity_id );
			if ( ! $entity ) {
				return new WP_Error( 'not_found', __( 'Student not found.', 'codeclove-school-management' ), 404 );
			}
			$table = Schema::students();
			$role  = 'codeclove_student';

			// Prevent linking the same WP user to multiple different student records
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Check existing student user link.
			$already_linked_student = $wpdb->get_row(
				$wpdb->prepare(
					'SELECT id, first_name, last_name FROM %i WHERE user_id = %d AND id != %d AND deleted_at IS NULL LIMIT 1',
					Schema::students(),
					$user_id,
					$entity_id
				),
				ARRAY_A
			);
			if ( $already_linked_student ) {
				return new WP_Error(
					'user_already_linked',
					sprintf(
						/* translators: 1: WP user login, 2: student name */
						__( 'WordPress user @%1$s is already linked to student %2$s.', 'codeclove-school-management' ),
						$wp_user->user_login,
						trim( ( $already_linked_student['first_name'] ?? '' ) . ' ' . ( $already_linked_student['last_name'] ?? '' ) )
					),
					400
				);
			}
		} else {
			$entity = $this->db_get_guardian_by_id( $entity_id );
			if ( ! $entity ) {
				return new WP_Error( 'not_found', __( 'Guardian not found.', 'codeclove-school-management' ), 404 );
			}
			$table = Schema::guardians();
			$role  = 'codeclove_guardian';
		}

		// Update user_id in database
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Portal account linking update.
		$wpdb->update(
			$table,
			[
				'user_id'    => $user_id,
				'updated_at' => current_time( 'mysql', true ),
			],
			[ 'id' => $entity_id ],
			[ '%d', '%s' ],
			[ '%d' ]
		);

		// Synchronize role: Ensure the user has the required portal role without removing existing roles
		if ( ! in_array( $role, (array) $wp_user->roles, true ) ) {
			$wp_user->add_role( $role );
		}

		Logger::info(
			sprintf( 'Linked existing user #%d (%s) to %s #%d', $user_id, $wp_user->user_login, $entity_type, $entity_id ),
			[ 'user_id' => $user_id, 'entity_type' => $entity_type, 'entity_id' => $entity_id ]
		);

		return [
			'user_id'      => (int) $wp_user->ID,
			'username'     => $wp_user->user_login,
			'email'        => $wp_user->user_email,
			'display_name' => $wp_user->display_name ?: $wp_user->user_login,
		];
	}

	/**
	 * Searches WordPress users for portal account linking.
	 *
	 * @param string $search Search query (username, name, email).
	 * @param string $email  Exact email match (e.g. from member profile).
	 * @return array
	 */
	public function search_portal_users( string $search = '', string $email = '' ): array {
		global $wpdb;

		$users     = [];
		$found_ids = [];

		// 1. Exact email match if provided
		if ( ! empty( $email ) && is_email( $email ) ) {
			$email_user = get_user_by( 'email', $email );
			if ( $email_user ) {
				$users[]     = $email_user;
				$found_ids[] = (int) $email_user->ID;
			}
		}

		// 2. Query search
		$search = trim( $search );
		if ( ! empty( $search ) ) {
			$query_args = [
				'search'         => '*' . $search . '*',
				'search_columns' => [ 'user_login', 'user_email', 'user_nicename', 'display_name' ],
				'number'         => 20,
				'orderby'        => 'display_name',
				'order'          => 'ASC',
			];
			if ( ! empty( $found_ids ) ) {
				$query_args['exclude'] = $found_ids;
			}

			$user_query = new \WP_User_Query( $query_args );
			$results    = $user_query->get_results();
			if ( ! empty( $results ) ) {
				array_push( $users, ...$results );
				$found_ids = wp_list_pluck( $users, 'ID' );
			}
		} elseif ( empty( $email ) ) {
			// If neither search nor email, return recent 10 users
			$user_query = new \WP_User_Query( [
				'number'  => 10,
				'orderby' => 'registered',
				'order'   => 'DESC',
			] );
			$results    = $user_query->get_results();
			if ( ! empty( $results ) ) {
				$users     = $results;
				$found_ids = wp_list_pluck( $results, 'ID' );
			}
		}

		if ( empty( $users ) ) {
			return [];
		}

		// Enrich users with linked student / guardian information
		$clean_ids = array_filter( array_map( 'intval', $found_ids ) );
		if ( empty( $clean_ids ) ) {
			$student_links  = [];
			$guardian_links = [];
		} else {
			$placeholders = implode( ',', array_fill( 0, count( $clean_ids ), '%d' ) );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$student_links = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT s.id, s.first_name, s.last_name, s.admission_number, s.user_id
					 FROM %i s
					 WHERE s.user_id IN ({$placeholders}) AND s.deleted_at IS NULL",
					Schema::students(),
					...$clean_ids
				),
				ARRAY_A
			) ?: [];

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$guardian_links = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT g.user_id, s.id as student_id, s.first_name, s.last_name, s.admission_number, sg.relationship
					 FROM %i g
					 INNER JOIN %i sg ON sg.guardian_id = g.id
					 INNER JOIN %i s ON s.id = sg.student_id
					 WHERE g.user_id IN ({$placeholders}) AND g.deleted_at IS NULL AND s.deleted_at IS NULL",
					Schema::guardians(),
					Schema::student_guardians(),
					Schema::students(),
					...$clean_ids
				),
				ARRAY_A
			) ?: [];
		}

		foreach ( $guardian_links as $gl ) {
			$students_by_user[ (int) $gl['user_id'] ][] = [
				'id'               => (int) $gl['student_id'],
				'name'             => trim( $gl['first_name'] . ' ' . $gl['last_name'] ),
				'admission_number' => $gl['admission_number'],
				'relationship'     => $gl['relationship'],
				'type'             => 'guardian',
			];
		}

		$output = [];
		foreach ( $users as $u ) {
			$uid   = (int) $u->ID;
			$wp_role_names = wp_roles()->role_names;
			$human_roles   = array_map( static function( $r ) use ( $wp_role_names ) {
				if ( isset( $wp_role_names[ $r ] ) ) {
					return translate_user_role( $wp_role_names[ $r ] );
				}
				if ( 'codeclove_student' === $r ) {
					return __( 'Student', 'codeclove-school-management' );
				}
				if ( 'codeclove_guardian' === $r ) {
					return __( 'Parent / Guardian', 'codeclove-school-management' );
				}
				return ucfirst( str_replace( [ 'codeclove_', '_' ], [ '', ' ' ], $r ) );
			}, (array) $u->roles );
			$output[] = [
				'id'              => $uid,
				'username'        => $u->user_login,
				'email'           => $u->user_email,
				'display_name'    => $u->display_name ?: $u->user_login,
				'roles'           => $human_roles,
				'linked_students' => $students_by_user[ $uid ] ?? [],
			];
		}

		return $output;
	}

	/**
	 * Sends a WordPress password reset email to a linked portal user.
	 *
	 * @param int    $entity_id   Student or Guardian ID.
	 * @param string $entity_type 'student' or 'guardian'.
	 * @return array{sent: bool, message: string}|WP_Error
	 */
	public function send_portal_password_reset( int $entity_id, string $entity_type ): array|WP_Error {
		if ( ! in_array( $entity_type, [ 'student', 'guardian' ], true ) ) {
			return new WP_Error( 'invalid_type', __( 'Invalid entity type. Must be student or guardian.', 'codeclove-school-management' ), 400 );
		}

		if ( 'student' === $entity_type ) {
			$entity = $this->db_get_student( $entity_id );
		} else {
			$entity = $this->db_get_guardian_by_id( $entity_id );
		}

		if ( ! $entity ) {
			return new WP_Error( 'not_found', ucfirst( $entity_type ) . ' not found.', 404 );
		}

		$user_id = ! empty( $entity['user_id'] ) ? (int) $entity['user_id'] : 0;
		if ( ! $user_id ) {
			return new WP_Error( 'no_account', __( 'No portal account is linked to this record.', 'codeclove-school-management' ), 400 );
		}

		$wp_user = get_userdata( $user_id );
		if ( ! $wp_user ) {
			return new WP_Error( 'user_not_found', __( 'The linked WordPress user was not found.', 'codeclove-school-management' ), 404 );
		}

		if ( empty( $wp_user->user_email ) || ! is_email( $wp_user->user_email ) ) {
			return new WP_Error( 'missing_email', __( 'This user does not have a valid email address on file to send a password reset.', 'codeclove-school-management' ), 400 );
		}

		// Trigger WordPress native password retrieval
		$reset_res = retrieve_password( $wp_user->user_login );
		if ( is_wp_error( $reset_res ) ) {
			return $reset_res;
		}

		Logger::info(
			sprintf( 'Sent password reset email for portal user #%d (%s) on %s #%d', $user_id, $wp_user->user_login, $entity_type, $entity_id ),
			[ 'user_id' => $user_id, 'entity_type' => $entity_type, 'entity_id' => $entity_id ]
		);

		return [
			'sent'    => true,
			'message' => sprintf(
				/* translators: %s: user email */
				__( 'Password reset instructions have been emailed to %s.', 'codeclove-school-management' ),
				$wp_user->user_email
			),
		];
	}

	/**
	 * Maps raw database joins to front-end DTO shape contracts.
	 *
	 * @param array $row
	 * @return array
	 */
	public function map_student( array $row ): array {
		$user_id        = ! empty( $row['user_id'] ) ? (int) $row['user_id'] : null;
		$portal_account = null;
		if ( $user_id ) {
			$wp_user = get_userdata( $user_id );
			if ( $wp_user ) {
				$portal_account = [
					'user_id'  => (int) $wp_user->ID,
					'username' => $wp_user->user_login,
					'email'    => $wp_user->user_email,
				];
			}
		}

		$student = [
			'id'               => (int) $row['id'],
			'user_id'          => $user_id,
			'portal_account'   => $portal_account,
			'student_number'   => $row['student_number'],
			'admission_number' => $row['admission_number'],
			'first_name'       => $row['first_name'],
			'middle_name'      => $row['middle_name'] ?: '',
			'last_name'        => $row['last_name'],
			'preferred_name'   => $row['preferred_name'] ?: '',
			'date_of_birth'    => $row['date_of_birth'] ?: '',
			'gender'           => strtolower( $row['gender'] ?: 'male' ),
			'admission_date'   => $row['admission_date'] ?: '',
			'graduation_year'  => $row['graduation_year'] !== null ? (int) $row['graduation_year'] : null,
			'photo_id'         => $row['photo_id'] !== null ? (int) $row['photo_id'] : null,
			'photo_url'        => ( $row['photo_id'] !== null ? wp_get_attachment_image_url( (int) $row['photo_id'], 'medium' ) : null ) ?: ( ( defined( 'CODECLOVE_URL' ) ? CODECLOVE_URL : '' ) . 'assets/defaults/avatar.svg' ),
			'status'           => $row['status'],
			'created_at'       => $row['created_at'],
			'updated_at'       => $row['updated_at'],
			'email'            => $row['email'] ?? '',
			'phone'            => $row['phone'] ?? '',
			'address_json'     => $row['address_json'] ?? null,
			'deleted_at'       => $row['deleted_at'] ?? null,
		];

		// Decode address
		$address = [
			'address'     => '',
			'city'        => '',
			'state'       => '',
			'postal_code' => '',
			'country'     => '',
		];
		if ( ! empty( $row['address_json'] ) ) {
			$decoded = json_decode( $row['address_json'], true );
			if ( is_array( $decoded ) ) {
				$address = array_merge( $address, $decoded );
				if ( empty( $address['postal_code'] ) && ! empty( $decoded['zip_code'] ) ) {
					$address['postal_code'] = $decoded['zip_code'];
				}
				unset( $address['zip_code'] );
			}
		}
		foreach ( $address as $key => $val ) {
			$student[ $key ] = $val;
		}
		// Decode student documents
		$student['documents'] = ! empty( $row['documents_json'] ) ? ( json_decode( $row['documents_json'], true ) ?: [] ) : [];


		// Decode subjects (now loaded from normalized student_subjects table)
		$student_id             = (int) $row['id'];
		$student['subject_ids'] = $this->db_get_student_subject_ids( $student_id );

		// Decode enrollments across all sessions
		$enrollments            = $this->db_get_student_enrollments( $student_id );
		$student['enrollments'] = $enrollments;

		if ( ! empty( $row['enrollment_id'] ) ) {
			$student['enrollment'] = [
				'id'                  => (int) $row['enrollment_id'],
				'student_id'          => (int) $row['id'],
				'academic_session_id' => (int) $row['academic_session_id'],
				'academic_unit_id'    => (int) $row['academic_unit_id'],
				'academic_group_id'   => $row['academic_group_id'] !== null ? (int) $row['academic_group_id'] : null,
				'unit_name'           => $row['unit_name'] ?? null,
				'group_name'          => $row['group_name'] ?? null,
				'roll_number'         => $row['roll_number'] ?: '',
				'starts_on'           => $row['starts_on'],
				'status'              => $row['enrollment_status'],
			];
		} elseif ( ! empty( $enrollments ) ) {
			// Fallback to latest historical enrollment
			$student['enrollment'] = $enrollments[0];
		}

		// Fetch all guardians for detailed parent mapping
		$guardians = $this->db_get_student_guardians( (int) $row['id'] );
		
		$student['father']           = null;
		$student['mother']           = null;
		$student['guardians']        = [];
		$student['primary_guardian'] = null;
		foreach ( $guardians as $g ) {
			$g_user_id = ! empty( $g['user_id'] ) ? (int) $g['user_id'] : null;
			$g_portal  = null;
			if ( $g_user_id ) {
				$wp_u = get_userdata( $g_user_id );
				if ( $wp_u ) {
					$g_portal = [
						'user_id'  => (int) $wp_u->ID,
						'username' => $wp_u->user_login,
						'email'    => $wp_u->user_email,
					];
				}
			}

			$is_primary = ! empty( $g['is_primary'] );

			$guardian_mapped = [
				'id'                   => (int) $g['id'],
				'user_id'              => $g_user_id,
				'portal_account'       => $g_portal,
				'first_name'           => $g['first_name'],
				'last_name'            => $g['last_name'],
				'email'                => $g['email'] ?: '',
				'phone'                => $g['phone'] ?: '',
				'occupation'           => $g['occupation'] ?: '',
				'status'               => $g['status'],
				'relationship'         => $g['relationship'] ?? '',
				'is_primary'           => $is_primary ? 1 : 0,
				'is_billing_contact'   => ! empty( $g['is_billing_contact'] ) ? 1 : 0,
				'is_emergency_contact' => ! empty( $g['is_emergency_contact'] ) ? 1 : 0,
			];

			$student['guardians'][] = $guardian_mapped;

			if ( $is_primary && null === $student['primary_guardian'] ) {
				$student['primary_guardian'] = $guardian_mapped;
			}

			if ( 'Father' === $g['relationship'] ) {
				$student['father'] = $guardian_mapped;
			} elseif ( 'Mother' === $g['relationship'] ) {
				$student['mother'] = $guardian_mapped;
			}
		}

		// Map other guardian (not Father/Mother)
		$has_other_guardian = false;
		foreach ( $guardians as $g ) {
			if ( 'Father' !== $g['relationship'] && 'Mother' !== $g['relationship'] ) {
				$g_user_id = ! empty( $g['user_id'] ) ? (int) $g['user_id'] : null;
				$g_portal  = null;
				if ( $g_user_id ) {
					$wp_u = get_userdata( $g_user_id );
					if ( $wp_u ) {
						$g_portal = [
							'user_id'  => (int) $wp_u->ID,
							'username' => $wp_u->user_login,
							'email'    => $wp_u->user_email,
						];
					}
				}

				$student['guardian'] = [
					'id'                   => (int) $g['id'],
					'user_id'              => $g_user_id,
					'portal_account'       => $g_portal,
					'first_name'           => $g['first_name'],
					'last_name'            => $g['last_name'],
					'email'                => $g['email'] ?: '',
					'phone'                => $g['phone'] ?: '',
					'status'               => $g['status'],
					'relationship'         => $g['relationship'] ?? '',
					'is_primary'           => ! empty( $g['is_primary'] ) ? 1 : 0,
					'is_billing_contact'   => ! empty( $g['is_billing_contact'] ) ? 1 : 0,
					'is_emergency_contact' => ! empty( $g['is_emergency_contact'] ) ? 1 : 0,
				];
				$student['relationship'] = $g['relationship'];
				$has_other_guardian = true;
				break;
			}
		}

		if ( ! $has_other_guardian ) {
			$student['guardian']     = null;
			$student['relationship'] = '';
		}

		if ( null === $student['primary_guardian'] ) {
			$student['primary_guardian'] = $student['father'] ?? $student['mother'] ?? $student['guardian'] ?? null;
		}

		// Determine primary_contact slug ('father' | 'mother' | 'guardian')
		if ( $student['primary_guardian'] ) {
			if ( $student['father'] && (int) $student['primary_guardian']['id'] === (int) $student['father']['id'] ) {
				$student['primary_contact'] = 'father';
			} elseif ( $student['mother'] && (int) $student['primary_guardian']['id'] === (int) $student['mother']['id'] ) {
				$student['primary_contact'] = 'mother';
			} else {
				$student['primary_contact'] = 'guardian';
			}
		} else {
			$student['primary_contact'] = 'father';
		}

		return $student;
	}

	/**
	 * Validates student creation payloads.
	 *
	 * @param array $payload
	 * @return array|WP_Error
	 */
	private function validate_admit_payload( array $payload, bool $is_update = false, ?int $student_id = null ): array|WP_Error {
		$clean = [];

		if ( empty( $payload['first_name'] ) ) {
			return new WP_Error( 'validation_failed', __( 'First name is required.', 'codeclove-school-management' ), 400 );
		}
		$clean['first_name'] = sanitize_text_field( $payload['first_name'] );

		$clean['middle_name'] = isset( $payload['middle_name'] ) ? sanitize_text_field( $payload['middle_name'] ) : '';

		if ( empty( $payload['last_name'] ) ) {
			return new WP_Error( 'validation_failed', __( 'Last name is required.', 'codeclove-school-management' ), 400 );
		}
		$clean['last_name'] = sanitize_text_field( $payload['last_name'] );

		$clean['date_of_birth'] = isset( $payload['date_of_birth'] ) ? sanitize_text_field( $payload['date_of_birth'] ) : '';
		$clean['gender']        = isset( $payload['gender'] ) ? strtolower( sanitize_text_field( $payload['gender'] ) ) : 'male';

		if ( isset( $payload['photo_id'] ) ) {
			$clean['photo_id'] = empty( $payload['photo_id'] ) ? null : (int) $payload['photo_id'];
		}
		if ( isset( $payload['documents'] ) && is_array( $payload['documents'] ) ) {
			$clean['documents'] = $this->sanitize_documents_payload( $payload['documents'] );
		}


		if ( ! $is_update ) {
			if ( empty( $payload['academic_session_id'] ) ) {
				return new WP_Error( 'validation_failed', __( 'Session is required.', 'codeclove-school-management' ), 400 );
			}
			$clean['academic_session_id'] = (int) $payload['academic_session_id'];
		} else {
			if ( isset( $payload['academic_session_id'] ) ) {
				$clean['academic_session_id'] = (int) $payload['academic_session_id'];
			}
		}

		if ( empty( $payload['academic_unit_id'] ) ) {
			return new WP_Error( 'validation_failed', __( 'Class Level is required.', 'codeclove-school-management' ), 400 );
		}
		$clean['academic_unit_id'] = (int) $payload['academic_unit_id'];

		if ( isset( $payload['academic_group_id'] ) ) {
			$clean['academic_group_id'] = $payload['academic_group_id'] ? (int) $payload['academic_group_id'] : null;
		}

		// Ensure at least Father, Mother, or Legal Guardian details are provided
		$has_father   = ! empty( $payload['father_first_name'] );
		$has_mother   = ! empty( $payload['mother_first_name'] );
		$has_guardian = ! empty( $payload['link_existing_guardian'] ) 
			? ! empty( $payload['guardian_id'] ) 
			: ( ! empty( $payload['guardian_first_name'] ) && ! empty( $payload['guardian_last_name'] ) );

		if ( ! $has_father && ! $has_mother && ! $has_guardian ) {
			return new WP_Error( 'validation_failed', __( 'At least Father, Mother, or Legal Guardian details must be provided.', 'codeclove-school-management' ), 400 );
		}

		$clean['link_existing_guardian'] = ! empty( $payload['link_existing_guardian'] );
		if ( $clean['link_existing_guardian'] ) {
			$clean['guardian_id'] = isset( $payload['guardian_id'] ) ? (int) $payload['guardian_id'] : null;
		} else {
			if ( ! empty( $payload['guardian_first_name'] ) ) {
				$clean['guardian_first_name'] = sanitize_text_field( $payload['guardian_first_name'] );
				if ( empty( $payload['guardian_last_name'] ) ) {
					return new WP_Error( 'validation_failed', __( 'Guardian last name is required.', 'codeclove-school-management' ), 400 );
				}
				$clean['guardian_last_name'] = sanitize_text_field( $payload['guardian_last_name'] );
				
				if ( ! empty( $payload['guardian_email'] ) ) {
					if ( ! is_email( $payload['guardian_email'] ) ) {
						return new WP_Error( 'validation_failed', __( 'Guardian email address is invalid.', 'codeclove-school-management' ), 400 );
					}
					$clean['guardian_email'] = sanitize_email( $payload['guardian_email'] );
				} else {
					$clean['guardian_email'] = '';
				}
				$clean['guardian_phone'] = isset( $payload['guardian_phone'] ) ? sanitize_text_field( $payload['guardian_phone'] ) : '';
			}
		}
		$clean['relationship'] = isset( $payload['relationship'] ) ? sanitize_text_field( $payload['relationship'] ) : 'guardian';

		// Primary contact selection ('father' | 'mother' | 'guardian')
		$primary_choice = isset( $payload['primary_contact'] ) ? sanitize_key( (string) $payload['primary_contact'] ) : '';
		if ( ! in_array( $primary_choice, [ 'father', 'mother', 'guardian' ], true ) ) {
			$primary_choice = '';
		}

		// Fallback to first available parent if unselected or empty
		if ( 'father' === $primary_choice && ! $has_father ) {
			$primary_choice = $has_mother ? 'mother' : 'guardian';
		} elseif ( 'mother' === $primary_choice && ! $has_mother ) {
			$primary_choice = $has_father ? 'father' : 'guardian';
		} elseif ( 'guardian' === $primary_choice && ! $has_guardian ) {
			$primary_choice = $has_father ? 'father' : ( $has_mother ? 'mother' : 'guardian' );
		} elseif ( empty( $primary_choice ) ) {
			$primary_choice = $has_father ? 'father' : ( $has_mother ? 'mother' : 'guardian' );
		}
		$clean['primary_contact'] = $primary_choice;

		// Optional linked guardian IDs for siblings
		$clean['father_guardian_id'] = ! empty( $payload['father_guardian_id'] ) ? (int) $payload['father_guardian_id'] : null;
		$clean['mother_guardian_id'] = ! empty( $payload['mother_guardian_id'] ) ? (int) $payload['mother_guardian_id'] : null;
		// New Student-level fields
		$clean['admission_date'] = isset( $payload['admission_date'] ) ? sanitize_text_field( $payload['admission_date'] ) : null;
		$clean['graduation_year'] = isset( $payload['graduation_year'] ) ? (int) $payload['graduation_year'] : null;
		$clean['admission_number'] = isset( $payload['admission_number'] ) ? sanitize_text_field( $payload['admission_number'] ) : '';
		$clean['roll_number']      = isset( $payload['roll_number'] ) ? sanitize_text_field( $payload['roll_number'] ) : '';

		if ( ! empty( $clean['admission_number'] ) ) {
			$existing = $this->db_get_student_by_admission_number( $clean['admission_number'] );
			if ( $existing && ( ! $is_update || (int) $existing['id'] !== $student_id ) ) {
				return new WP_Error( 'validation_failed', __( 'Admission ID already in use.', 'codeclove-school-management' ), 400 );
			}
		}

		// Student direct contact info
		if ( ! empty( $payload['email'] ) ) {
			if ( ! is_email( $payload['email'] ) ) {
				return new WP_Error( 'validation_failed', __( 'Student email address is invalid.', 'codeclove-school-management' ), 400 );
			}
			$clean['email'] = sanitize_email( $payload['email'] );
		} elseif ( array_key_exists( 'email', $payload ) ) {
			$clean['email'] = null;
		}

		if ( ! empty( $payload['phone'] ) ) {
			$clean['phone'] = sanitize_text_field( $payload['phone'] );
		} elseif ( array_key_exists( 'phone', $payload ) ) {
			$clean['phone'] = null;
		}

		// Address fields -> serialized as address_json
		if ( isset( $payload['address'] ) || isset( $payload['city'] ) || isset( $payload['state'] ) || isset( $payload['postal_code'] ) || isset( $payload['zip_code'] ) || isset( $payload['country'] ) ) {
			$p_code = isset( $payload['postal_code'] ) ? sanitize_text_field( $payload['postal_code'] ) : ( isset( $payload['zip_code'] ) ? sanitize_text_field( $payload['zip_code'] ) : '' );
			$address_data = [
				'address'     => isset( $payload['address'] ) ? sanitize_textarea_field( $payload['address'] ) : '',
				'city'        => isset( $payload['city'] ) ? sanitize_text_field( $payload['city'] ) : '',
				'state'       => isset( $payload['state'] ) ? sanitize_text_field( $payload['state'] ) : '',
				'postal_code' => $p_code,
				'country'     => isset( $payload['country'] ) ? sanitize_text_field( $payload['country'] ) : '',
			];
			$clean['address_json'] = wp_json_encode( $address_data );
		} elseif ( ! empty( $payload['address_json'] ) && is_string( $payload['address_json'] ) ) {
			$clean['address_json'] = $payload['address_json'];
		} else {
			$clean['address_json'] = null;
		}

		// Subject IDs -> array of integers
		if ( isset( $payload['subject_ids'] ) && is_array( $payload['subject_ids'] ) ) {
			$clean['subject_ids'] = array_map( 'intval', $payload['subject_ids'] );
		} else {
			$clean['subject_ids'] = [];
		}

		// Father Details
		if ( ! empty( $payload['father_first_name'] ) ) {
			$clean['father_first_name'] = sanitize_text_field( $payload['father_first_name'] );
			if ( empty( $payload['father_last_name'] ) ) {
				return new WP_Error( 'validation_failed', __( 'Father last name is required.', 'codeclove-school-management' ), 400 );
			}
			$clean['father_last_name'] = sanitize_text_field( $payload['father_last_name'] );
			
			if ( ! empty( $payload['father_email'] ) ) {
				if ( ! is_email( $payload['father_email'] ) ) {
					return new WP_Error( 'validation_failed', __( 'Father email address is invalid.', 'codeclove-school-management' ), 400 );
				}
				$clean['father_email'] = sanitize_email( $payload['father_email'] );
			} else {
				$clean['father_email'] = '';
			}
			$clean['father_phone']      = isset( $payload['father_phone'] ) ? sanitize_text_field( $payload['father_phone'] ) : '';
			$clean['father_occupation'] = isset( $payload['father_occupation'] ) ? sanitize_text_field( $payload['father_occupation'] ) : '';
		}

		// Mother Details
		if ( ! empty( $payload['mother_first_name'] ) ) {
			$clean['mother_first_name'] = sanitize_text_field( $payload['mother_first_name'] );
			if ( empty( $payload['mother_last_name'] ) ) {
				return new WP_Error( 'validation_failed', __( 'Mother last name is required.', 'codeclove-school-management' ), 400 );
			}
			$clean['mother_last_name'] = sanitize_text_field( $payload['mother_last_name'] );
			
			if ( ! empty( $payload['mother_email'] ) ) {
				if ( ! is_email( $payload['mother_email'] ) ) {
					return new WP_Error( 'validation_failed', __( 'Mother email address is invalid.', 'codeclove-school-management' ), 400 );
				}
				$clean['mother_email'] = sanitize_email( $payload['mother_email'] );
			} else {
				$clean['mother_email'] = '';
			}
			$clean['mother_phone']      = isset( $payload['mother_phone'] ) ? sanitize_text_field( $payload['mother_phone'] ) : '';
			$clean['mother_occupation'] = isset( $payload['mother_occupation'] ) ? sanitize_text_field( $payload['mother_occupation'] ) : '';
		}

		return $clean;
	}

	/**
	 * Validates student update payloads.
	 *
	 * @param array $payload
	 * @return array|WP_Error
	 */
	private function validate_update_payload( array $payload, int $student_id ): array|WP_Error {
		$clean = $this->validate_admit_payload( $payload, true, $student_id );
		if ( is_wp_error( $clean ) ) {
			return $clean;
		}

		if ( isset( $payload['status'] ) ) {
			$clean['status'] = sanitize_text_field( $payload['status'] );
		}

		return $clean;
	}

	/**
	 * Performs bulk actions on students.
	 *
	 * @param array $payload Payload (action, status, ids).
	 * @return array|WP_Error
	 */
	public function bulk_action( array $payload ): array|WP_Error {
		global $wpdb;
		$action = $payload['action'] ?? '';
		$ids    = $payload['ids'] ?? [];

		if ( empty( $ids ) || ! is_array( $ids ) ) {
			return new WP_Error( 'codeclove_invalid_ids', __( 'No IDs provided.', 'codeclove-school-management' ), 400 );
		}

		$ids = array_map( 'intval', $ids );
		$table = Schema::students();

		if ( 'status' === $action ) {
			$status = $payload['status'] ?? '';
			if ( ! in_array( $status, [ 'active', 'inactive', 'graduated', 'withdrawn' ], true ) ) {
				return new WP_Error( 'codeclove_invalid_status', __( 'Invalid status provided.', 'codeclove-school-management' ), 400 );
			}
			$table        = Schema::students();
			$placeholders = implode( ',', array_fill( 0, count( $ids ), '%d' ) );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare
			$result = $wpdb->query(
				$wpdb->prepare(
					"UPDATE %i SET status = %s WHERE id IN ({$placeholders})",
					$table,
					$status,
					...$ids
				)
			);
			return [
				'success'       => true,
				'updated_count' => false !== $result ? count( $ids ) : 0,
			];
		}

		if ( 'assign_section' === $action ) {
			$unit_id  = isset( $payload['unit_id'] ) ? (int) $payload['unit_id'] : 0;
			$group_id = ! empty( $payload['group_id'] ) ? (int) $payload['group_id'] : null;

			if ( ! $unit_id ) {
				return new WP_Error( 'validation_failed', __( 'Class Level ID is required for section assignment.', 'codeclove-school-management' ), 400 );
			}

			$success_count = 0;
			$errors = [];
			foreach ( $ids as $id ) {
				$enrollment = $this->db_get_active_enrollment( $id );
				if ( $enrollment ) {
					$updated = $this->db_update_enrollment( (int) $enrollment['id'], [
						'academic_unit_id'  => $unit_id,
						'academic_group_id' => $group_id,
					] );
					if ( $updated ) {
						$success_count++;
					} else {
						$errors[] = "ID {$id}: Failed to update enrollment.";
					}
				} else {
					$session_id = isset( $payload['session_id'] ) ? (int) $payload['session_id'] : 0;
					if ( ! $session_id ) {
						// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Custom database table query.
						$session_id = (int) $wpdb->get_var(
							$wpdb->prepare(
								'SELECT id FROM %i WHERE status = %s LIMIT 1',
								Schema::sessions(),
								'active'
							)
						);
					}
					if ( $session_id ) {
						$enroll_id = $this->db_create_enrollment( [
							'student_id'          => $id,
							'academic_session_id' => $session_id,
							'academic_unit_id'    => $unit_id,
							'academic_group_id'   => $group_id,
							'starts_on'           => gmdate( 'Y-m-d' ),
							'status'              => 'active',
						] );
						if ( $enroll_id ) {
							$success_count++;
						} else {
							$errors[] = "ID {$id}: Failed to create new enrollment.";
						}
					} else {
						$errors[] = "ID {$id}: No active enrollment found and session is not specified.";
					}
				}
			}
			return [
				'success'       => true,
				'updated_count' => $success_count,
				'errors'        => $errors,
			];
		}

		if ( 'delete' === $action ) {
			$errors = [];
			$deleted_count = 0;
			foreach ( $ids as $id ) {
				$res = $this->db_delete_student( (int) $id );
				if ( ! $res ) {
					$errors[] = "ID {$id}: Failed to delete student.";
				} else {
					$deleted_count++;
				}
			}
			if ( ! empty( $errors ) && 0 === $deleted_count ) {
				return new WP_Error( 'codeclove_bulk_delete_failed', implode( '; ', $errors ), 400 );
			}
			return [
				'success'       => true,
				'deleted_count' => $deleted_count,
				'errors'        => $errors,
			];
		}

		if ( 'restore' === $action ) {
			$errors = [];
			$restored_count = 0;
			foreach ( $ids as $id ) {
				$res = $this->db_restore_student( (int) $id );
				if ( ! $res ) {
					$errors[] = "ID {$id}: Failed to restore student.";
				} else {
					$restored_count++;
				}
			}
			if ( ! empty( $errors ) && 0 === $restored_count ) {
				return new WP_Error( 'codeclove_bulk_restore_failed', implode( '; ', $errors ), 400 );
			}
			return [
				'success'        => true,
				'restored_count' => $restored_count,
				'errors'         => $errors,
			];
		}

		if ( 'force_delete' === $action ) {
			$errors = [];
			$deleted_count = 0;
			foreach ( $ids as $id ) {
				$res = $this->db_force_delete_student( (int) $id );
				if ( is_wp_error( $res ) ) {
					$errors[] = "ID {$id}: " . $res->get_error_message();
				} elseif ( ! $res ) {
					$errors[] = "ID {$id}: Failed to permanently delete student.";
				} else {
					$deleted_count++;
				}
			}
			if ( ! empty( $errors ) && 0 === $deleted_count ) {
				return new WP_Error( 'codeclove_bulk_force_delete_failed', implode( '; ', $errors ), 400 );
			}
			return [
				'success'       => true,
				'deleted_count' => $deleted_count,
				'errors'        => $errors,
			];
		}

		return new WP_Error( 'codeclove_invalid_action', __( 'Invalid bulk action.', 'codeclove-school-management' ), 400 );
	}

	/**
	 * Saves student father and mother guardian records and links them.
	 *
	 * @param int   $student_id Student ID.
	 * @param array $validated  Validated payload.
	 * @return void
	 */
	public function save_student_parents( int $student_id, array $validated ): void {
		global $wpdb;
		$student_guardians_table = Schema::student_guardians();

		$existing_guardians = $this->db_get_student_guardians( $student_id );
		
		$father_guardian_id = null;
		$mother_guardian_id = null;
		$other_guardian_id  = null;
		
		foreach ( $existing_guardians as $eg ) {
			if ( 'Father' === $eg['relationship'] ) {
				$father_guardian_id = (int) $eg['id'];
			} elseif ( 'Mother' === $eg['relationship'] ) {
				$mother_guardian_id = (int) $eg['id'];
			} else {
				$other_guardian_id = (int) $eg['id'];
			}
		}

		if ( empty( $father_guardian_id ) && ! empty( $validated['father_guardian_id'] ) ) {
			$father_guardian_id = (int) $validated['father_guardian_id'];
		}
		if ( empty( $mother_guardian_id ) && ! empty( $validated['mother_guardian_id'] ) ) {
			$mother_guardian_id = (int) $validated['mother_guardian_id'];
		}
		$primary_choice = $validated['primary_contact'] ?? '';
		$has_father     = ! empty( $validated['father_first_name'] );
		$has_mother     = ! empty( $validated['mother_first_name'] );
		$has_guardian   = ! empty( $validated['link_existing_guardian'] )
			? ! empty( $validated['guardian_id'] )
			: ( ! empty( $validated['guardian_first_name'] ) );

		if ( 'father' === $primary_choice && ! $has_father ) {
			$primary_choice = $has_mother ? 'mother' : 'guardian';
		} elseif ( 'mother' === $primary_choice && ! $has_mother ) {
			$primary_choice = $has_father ? 'father' : 'guardian';
		} elseif ( 'guardian' === $primary_choice && ! $has_guardian ) {
			$primary_choice = $has_father ? 'father' : ( $has_mother ? 'mother' : 'guardian' );
		} elseif ( empty( $primary_choice ) ) {
			$primary_choice = $has_father ? 'father' : ( $has_mother ? 'mother' : 'guardian' );
		}

		// 1. Father Details
		if ( $has_father ) {
			$father_data = [
				'first_name' => $validated['father_first_name'],
				'last_name'  => $validated['father_last_name'] ?? '',
				'email'      => $validated['father_email'] ?? '',
				'phone'      => $validated['father_phone'] ?? '',
				'occupation' => $validated['father_occupation'] ?? '',
				'status'     => 'active',
				'updated_at' => current_time( 'mysql', true ),
			];
			$is_primary = ( 'father' === $primary_choice ) ? 1 : 0;
			if ( $father_guardian_id ) {
				$this->db_update_guardian( $father_guardian_id, $father_data );
				$this->db_upsert_student_guardian_link( $student_id, $father_guardian_id, 'Father', $is_primary );
			} else {
				$father_data['created_at'] = current_time( 'mysql', true );
				$father_guardian_id = $this->db_create_guardian( $father_data );
				if ( $father_guardian_id ) {
					$this->db_link_student_guardian( [
						'student_id'           => $student_id,
						'guardian_id'          => $father_guardian_id,
						'relationship'         => 'Father',
						'is_primary'           => $is_primary,
						'is_billing_contact'   => $is_primary,
						'is_emergency_contact' => 1,
						'created_at'           => current_time( 'mysql', true ),
					] );
				}
			}
		} elseif ( $father_guardian_id ) {
			// Father details cleared
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->delete( $student_guardians_table, [
				'student_id'  => $student_id,
				'guardian_id' => $father_guardian_id,
			] );
		}

		// 2. Mother Details
		if ( $has_mother ) {
			$mother_data = [
				'first_name' => $validated['mother_first_name'],
				'last_name'  => $validated['mother_last_name'] ?? '',
				'email'      => $validated['mother_email'] ?? '',
				'phone'      => $validated['mother_phone'] ?? '',
				'occupation' => $validated['mother_occupation'] ?? '',
				'status'     => 'active',
				'updated_at' => current_time( 'mysql', true ),
			];
			$is_primary = ( 'mother' === $primary_choice ) ? 1 : 0;
			if ( $mother_guardian_id ) {
				$this->db_update_guardian( $mother_guardian_id, $mother_data );
				$this->db_upsert_student_guardian_link( $student_id, $mother_guardian_id, 'Mother', $is_primary );
			} else {
				$mother_data['created_at'] = current_time( 'mysql', true );
				$mother_guardian_id = $this->db_create_guardian( $mother_data );
				if ( $mother_guardian_id ) {
					$this->db_link_student_guardian( [
						'student_id'           => $student_id,
						'guardian_id'          => $mother_guardian_id,
						'relationship'         => 'Mother',
						'is_primary'           => $is_primary,
						'is_billing_contact'   => $is_primary,
						'is_emergency_contact' => 1,
						'created_at'           => current_time( 'mysql', true ),
					] );
				}
			}
		} elseif ( $mother_guardian_id ) {
			// Mother details cleared
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->delete( $student_guardians_table, [
				'student_id'  => $student_id,
				'guardian_id' => $mother_guardian_id,
			] );
		}

		// 3. Other Legal Guardian Details
		// Clean existing other guardian link first if any
		if ( $other_guardian_id ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->delete( $student_guardians_table, [
				'student_id'  => $student_id,
				'guardian_id' => $other_guardian_id,
			] );
		}

		$is_guardian_primary = ( 'guardian' === $primary_choice ) ? 1 : 0;
		if ( ! empty( $validated['link_existing_guardian'] ) && ! empty( $validated['guardian_id'] ) ) {
			$guardian_id = (int) $validated['guardian_id'];
			$this->db_link_student_guardian( [
				'student_id'           => $student_id,
				'guardian_id'          => $guardian_id,
				'relationship'         => $validated['relationship'] ?? 'guardian',
				'is_primary'           => $is_guardian_primary,
				'is_billing_contact'   => $is_guardian_primary,
				'is_emergency_contact' => 1,
				'created_at'           => current_time( 'mysql', true ),
			] );
		} elseif ( ! empty( $validated['guardian_first_name'] ) ) {
			$guardian_data = [
				'first_name' => $validated['guardian_first_name'],
				'last_name'  => $validated['guardian_last_name'] ?? '',
				'email'      => $validated['guardian_email'] ?? '',
				'phone'      => $validated['guardian_phone'] ?? '',
				'status'     => 'active',
				'updated_at' => current_time( 'mysql', true ),
			];
			if ( $other_guardian_id ) {
				$this->db_update_guardian( $other_guardian_id, $guardian_data );
				$guardian_id = $other_guardian_id;
			} else {
				$guardian_data['created_at'] = current_time( 'mysql', true );
				$guardian_id = $this->db_create_guardian( $guardian_data );
			}
			if ( $guardian_id ) {
				$this->db_link_student_guardian( [
					'student_id'           => $student_id,
					'guardian_id'          => $guardian_id,
					'relationship'         => $validated['relationship'] ?? 'guardian',
					'is_primary'           => $is_guardian_primary,
					'is_billing_contact'   => $is_guardian_primary,
					'is_emergency_contact' => 1,
					'created_at'           => current_time( 'mysql', true ),
				] );
			}
		}

		// 4. Ensure exactly one primary guardian exists
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$primary_count = (int) $wpdb->get_var(
			$wpdb->prepare(
				'SELECT COUNT(*) FROM %i WHERE student_id = %d AND is_primary = 1',
				$student_guardians_table,
				$student_id
			)
		);
		if ( 0 === $primary_count ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$first_link_id = $wpdb->get_var(
				$wpdb->prepare(
					'SELECT id FROM %i WHERE student_id = %d ORDER BY id ASC LIMIT 1',
					$student_guardians_table,
					$student_id
				)
			);
			if ( $first_link_id ) {
				// phpcs:ignore WordPress.DB.DirectDatabaseQuery
				$wpdb->update(
					$student_guardians_table,
					[
						'is_primary'         => 1,
						'is_billing_contact' => 1,
					],
					[ 'id' => (int) $first_link_id ]
				);
			}
		}
	}

	// ─── Database Operations ─────────────────────────────────────────────────

	/**
	 * Builds shared WHERE conditions, JOINs, and binds for student queries.
	 *
	 * @param array $args Query arguments.
	 * @return array{where_sql: string, extra_binds: array, enrollment_join: string, where_deleted: string}
	 */
	private function build_students_query_clauses( array $args = [] ): array {
		global $wpdb;

		$is_trash           = ( 'trash' === ( $args['status'] ?? '' ) );
		$where_deleted      = $is_trash ? 'WHERE s.deleted_at IS NOT NULL' : 'WHERE s.deleted_at IS NULL';
		$has_session_filter = ! empty( $args['academic_session_id'] );
		$enrollment_join    = $has_session_filter
			? $wpdb->prepare( 'INNER JOIN %i se ON se.student_id = s.id AND se.academic_session_id = %d', Schema::enrollments(), (int) $args['academic_session_id'] )
			: $wpdb->prepare( 'LEFT JOIN %i se ON se.student_id = s.id AND se.status = %s', Schema::enrollments(), 'active' );

		$where_clauses = [];
		$extra_binds   = [];

		if ( ! empty( $args['academic_unit_id'] ) ) {
			$where_clauses[] = 'se.academic_unit_id = %d';
			$extra_binds[]   = (int) $args['academic_unit_id'];
		}

		if ( ! empty( $args['academic_group_id'] ) ) {
			$where_clauses[] = 'se.academic_group_id = %d';
			$extra_binds[]   = (int) $args['academic_group_id'];
		}

		if ( isset( $args['status'] ) && '' !== $args['status'] && 'trash' !== $args['status'] ) {
			$where_clauses[] = 's.status = %s';
			$extra_binds[]   = $args['status'];
		}

		if ( isset( $args['search'] ) && '' !== $args['search'] ) {
			$where_clauses[] = '(s.first_name LIKE %s OR s.last_name LIKE %s OR s.student_number LIKE %s OR s.admission_number LIKE %s OR se.roll_number LIKE %s OR g.first_name LIKE %s OR g.last_name LIKE %s)';
			$like            = '%' . $wpdb->esc_like( $args['search'] ) . '%';
			for ( $i = 0; $i < 7; $i++ ) {
				$extra_binds[] = $like;
			}
		}

		$where_sql = ! empty( $where_clauses ) ? ' AND ' . implode( ' AND ', $where_clauses ) : '';

		return [
			'where_sql'       => $where_sql,
			'extra_binds'     => $extra_binds,
			'enrollment_join' => $enrollment_join,
			'where_deleted'   => $where_deleted,
		];
	}

	/**
	 * Gets students matching arguments.
	 */
	private function db_get_students( array $args = [] ): array {
		global $wpdb;

		$defaults = [
			'limit'               => 25,
			'offset'              => 0,
			'search'              => '',
			'status'              => '',
			'academic_session_id' => null,
			'academic_unit_id'    => null,
			'academic_group_id'   => null,
			'orderby'             => '',
			'order'               => '',
		];
		$params  = array_merge( $defaults, $args );
		$clauses = $this->build_students_query_clauses( $params );

		$query = 'SELECT s.*, 
			se.id as enrollment_id, se.academic_session_id, se.academic_unit_id, se.academic_group_id, se.roll_number, se.starts_on, se.status as enrollment_status,
			u.name as unit_name,
			grp.name as group_name,
			g.id as guardian_id, g.first_name as guardian_first_name, g.last_name as guardian_last_name, g.email as guardian_email, g.phone as guardian_phone,
			sg.relationship as guardian_relationship
			FROM %i s
			' . $clauses['enrollment_join'] . '
			LEFT JOIN %i u ON u.id = se.academic_unit_id
			LEFT JOIN %i grp ON grp.id = se.academic_group_id
			LEFT JOIN %i sg ON sg.student_id = s.id AND sg.is_primary = 1
			LEFT JOIN %i g ON g.id = sg.guardian_id AND g.deleted_at IS NULL
			' . $clauses['where_deleted'] . $clauses['where_sql'];

		$binds = array_merge(
			[ Schema::students(), Schema::units(), Schema::groups(), Schema::student_guardians(), Schema::guardians() ],
			$clauses['extra_binds']
		);

		$orderby = ! empty( $params['orderby'] ) ? sanitize_text_field( $params['orderby'] ) : 'created_at';
		$order   = ! empty( $params['order'] ) && in_array( strtolower( $params['order'] ), [ 'asc', 'desc' ], true ) ? strtoupper( $params['order'] ) : 'DESC';

		$orderby_whitelist = [
			'first_name'       => 's.first_name',
			'student_number'   => 's.student_number',
			'admission_number' => 's.admission_number',
			'created_at'       => 's.created_at',
			'status'           => 's.status',
		];

		$orderby_sql = isset( $orderby_whitelist[ $orderby ] ) ? $orderby_whitelist[ $orderby ] : 's.created_at';

		$query   .= " ORDER BY {$orderby_sql} {$order}, s.id DESC";
		$query   .= ' LIMIT %d OFFSET %d';
		$binds[] = (int) $params['limit'];
		$binds[] = (int) $params['offset'];

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Students list query with dynamic clauses.
		$results = $wpdb->get_results( $wpdb->prepare( $query, ...$binds ), ARRAY_A );

		return is_array( $results ) ? $results : [];
	}

	/**
	 * Counts students matching the filters.
	 */
	public function db_count_students( array $args = [] ): int {
		global $wpdb;

		$clauses = $this->build_students_query_clauses( $args );

		$query = 'SELECT COUNT(*) FROM %i s
			' . $clauses['enrollment_join'] . '
			LEFT JOIN %i sg ON sg.student_id = s.id AND sg.is_primary = 1
			LEFT JOIN %i g ON g.id = sg.guardian_id AND g.deleted_at IS NULL
			' . $clauses['where_deleted'] . $clauses['where_sql'];

		$binds = array_merge(
			[ Schema::students(), Schema::student_guardians(), Schema::guardians() ],
			$clauses['extra_binds']
		);

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Students count query with dynamic clauses.
		$count = $wpdb->get_var( $wpdb->prepare( $query, ...$binds ) );

		return (int) $count;
	}
	/**
	 * Gets a single student by ID.
	 */
	private function db_get_student( int $id ): ?array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Single student full profile lookup.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT s.*, 
				se.id as enrollment_id, se.academic_session_id, se.academic_unit_id, se.academic_group_id, se.roll_number, se.starts_on, se.status as enrollment_status,
				u.name as unit_name,
				grp.name as group_name,
				g.id as guardian_id, g.first_name as guardian_first_name, g.last_name as guardian_last_name, g.email as guardian_email, g.phone as guardian_phone,
				sg.relationship as guardian_relationship
				FROM %i s
				LEFT JOIN %i se ON se.student_id = s.id AND se.status = %s
				LEFT JOIN %i u ON u.id = se.academic_unit_id
				LEFT JOIN %i grp ON grp.id = se.academic_group_id
				LEFT JOIN %i sg ON sg.student_id = s.id AND sg.is_primary = %d
				LEFT JOIN %i g ON g.id = sg.guardian_id AND g.deleted_at IS NULL
				WHERE s.id = %d AND s.deleted_at IS NULL LIMIT %d',
				Schema::students(),
				Schema::enrollments(),
				'active',
				Schema::units(),
				Schema::groups(),
				Schema::student_guardians(),
				1,
				Schema::guardians(),
				$id,
				1
			),
			ARRAY_A
		);

		return is_array( $row ) ? $row : null;
	}

	/**
	 * Gets a student profile by their admission number.
	 */
	private function db_get_student_by_admission_number( string $admission_number ): ?array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Student lookup by admission number.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE admission_number = %s AND deleted_at IS NULL LIMIT 1',
				Schema::students(),
				$admission_number
			),
			ARRAY_A
		);

		return is_array( $row ) ? $row : null;
	}

	/**
	 * Creates a student base record.
	 */
	public function db_create_student( array $data ): ?int {
		global $wpdb;
		$table = Schema::students();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->insert( $table, $data );
		// phpcs:enable

		if ( ! $result ) {
			Logger::error( 'Failed to insert student record', $wpdb->last_error );
			return null;
		}

		return (int) $wpdb->insert_id;
	}

	/**
	 * Updates student base record.
	 */
	private function db_update_student( int $id, array $data ): bool {
		global $wpdb;
		$table = Schema::students();

		$removed_att_ids = [];
		if ( array_key_exists( 'documents_json', $data ) ) {
			// Compare previous documents with new documents to clean up any removed attachments.
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$prev_docs_json = $wpdb->get_var(
				$wpdb->prepare( 'SELECT documents_json FROM %i WHERE id = %d', $table, $id )
			);
			if ( $prev_docs_json ) {
				$prev_docs = json_decode( (string) $prev_docs_json, true ) ?: [];
				$new_docs  = json_decode( (string) $data['documents_json'], true ) ?: [];
				$new_ids   = array_filter( array_column( $new_docs, 'attachment_id' ) );
				foreach ( $prev_docs as $pdoc ) {
					$prev_att_id = (int) ( $pdoc['attachment_id'] ?? 0 );
					if ( $prev_att_id > 0 && ! in_array( $prev_att_id, $new_ids, true ) ) {
						$removed_att_ids[] = $prev_att_id;
					}
				}
			}
		}

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->update( $table, $data, [ 'id' => $id ] );
		// phpcs:enable
		if ( false === $result ) {
			Logger::error( sprintf( 'Failed to update student record [ID %d]', $id ), $wpdb->last_error );
			return false;
		}

		// Now that the student table is updated, delete unreferenced attachments from storage.
		foreach ( $removed_att_ids as $removed_id ) {
			DocumentService::delete_attachment_if_unreferenced( $removed_id );
		}

		return true;
	}

	/**
	 * Creates an enrollment record.
	 */
	public function db_create_enrollment( array $data ): ?int {
		global $wpdb;
		$table = Schema::enrollments();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->insert( $table, $data );
		// phpcs:enable

		return $result ? (int) $wpdb->insert_id : null;
	}

	/**
	 * Updates enrollment record.
	 */
	private function db_update_enrollment( int $id, array $data ): bool {
		global $wpdb;
		$table = Schema::enrollments();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->update( $table, $data, [ 'id' => $id ] );
		// phpcs:enable

		return false !== $result;
	}

	/**
	 * Gets active enrollment for a student.
	 */
	private function db_get_active_enrollment( int $student_id ): ?array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Student active enrollment query.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE student_id = %d AND status = %s LIMIT 1',
				Schema::enrollments(),
				$student_id,
				'active'
			),
			ARRAY_A
		);

		return is_array( $row ) ? $row : null;
	}

	/**
	 * Creates a guardian record.
	 */
	public function db_create_guardian( array $data ): ?int {
		global $wpdb;
		$table = Schema::guardians();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->insert( $table, $data );
		// phpcs:enable

		return $result ? (int) $wpdb->insert_id : null;
	}

	/**
	 * Updates a guardian record.
	 */
	private function db_update_guardian( int $id, array $data ): bool {
		global $wpdb;
		$table = Schema::guardians();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->update( $table, $data, [ 'id' => $id ] );
		// phpcs:enable

		return false !== $result;
	}

	/**
	 * Links student to a guardian.
	 */
	public function db_link_student_guardian( array $data ): ?int {
		global $wpdb;
		$table = Schema::student_guardians();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->insert( $table, $data );
		// phpcs:enable

		return $result ? (int) $wpdb->insert_id : null;
	}
	/**
	 * Links or updates a student-guardian junction record.
	 */
	private function db_upsert_student_guardian_link( int $student_id, int $guardian_id, string $relationship, int $is_primary, int $is_emergency = 1 ): void {
		global $wpdb;
		$table = Schema::student_guardians();

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$has_link = $wpdb->get_var(
			$wpdb->prepare(
				'SELECT id FROM %i WHERE student_id = %d AND guardian_id = %d LIMIT 1',
				$table,
				$student_id,
				$guardian_id
			)
		);

		if ( $has_link ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->update(
				$table,
				[
					'is_primary'           => $is_primary,
					'is_billing_contact'   => $is_primary,
					'is_emergency_contact' => $is_emergency,
					'updated_at'           => current_time( 'mysql', true ),
				],
				[
					'student_id'  => $student_id,
					'guardian_id' => $guardian_id,
				]
			);
		} else {
			$this->db_link_student_guardian( [
				'student_id'           => $student_id,
				'guardian_id'          => $guardian_id,
				'relationship'         => $relationship,
				'is_primary'           => $is_primary,
				'is_billing_contact'   => $is_primary,
				'is_emergency_contact' => $is_emergency,
				'created_at'           => current_time( 'mysql', true ),
			] );
		}
	}

	/**
	 * Removes linked guardians for a student.
	 */
	private function db_clear_student_guardians( int $student_id ): bool {
		global $wpdb;
		$table = Schema::student_guardians();

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->delete( $table, [ 'student_id' => $student_id ] );
		// phpcs:enable

		return false !== $result;
	}

	/**
	 * Gets a guardian by primary ID.
	 *
	 * @param int $id
	 * @return array|null
	 */
	public function db_get_guardian_by_id( int $id ): ?array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Guardian lookup by ID.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE id = %d AND deleted_at IS NULL LIMIT 1',
				Schema::guardians(),
				$id
			),
			ARRAY_A
		);

		return is_array( $row ) ? $row : null;
	}

	/**
	 * Gets a guardian by email.
	 */
	private function db_get_guardian_by_email( string $email ): ?array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Guardian lookup by email.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE email = %s AND deleted_at IS NULL LIMIT 1',
				Schema::guardians(),
				$email
			),
			ARRAY_A
		);

		return is_array( $row ) ? $row : null;
	}

	/**
	 * Gets all guardians.
	 */
	private function db_get_guardians(): array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- List active guardians query.
		$results = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE status = %s AND deleted_at IS NULL ORDER BY last_name ASC, first_name ASC',
				Schema::guardians(),
				'active'
			),
			ARRAY_A
		);

		return is_array( $results ) ? $results : [];
	}

	/**
	 * Gets active enrollment counts grouped by group ID.
	 */
	private function db_get_group_enrollment_counts(): array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Group enrollment counts query.
		$results = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT academic_group_id, COUNT(*) as active_count FROM %i WHERE status = %s AND academic_group_id IS NOT NULL GROUP BY academic_group_id',
				Schema::enrollments(),
				'active'
			),
			ARRAY_A
		);

		return is_array( $results ) ? $results : [];
	}

	/**
	 * Soft deletes a student and marks active enrollments as suspended.
	 */
	public function db_delete_student( int $id ): bool {
		global $wpdb;
		$table = Schema::students();
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->update(
			$table,
			[ 'deleted_at' => gmdate( 'Y-m-d H:i:s' ) ],
			[ 'id' => $id ]
		);
		if ( false !== $result ) {
			$wpdb->update(
				Schema::enrollments(),
				[ 'status' => 'suspended' ],
				[ 'student_id' => $id, 'status' => 'active' ]
			);
		}
		// phpcs:enable
		return false !== $result;
	}

	/**
	 * Restores a soft-deleted student and reactivates suspended enrollments.
	 */
	public function db_restore_student( int $id ): bool {
		global $wpdb;
		$table = Schema::students();
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$result = $wpdb->update(
			$table,
			[ 'deleted_at' => null ],
			[ 'id' => $id ]
		);
		if ( false !== $result ) {
			$wpdb->update(
				Schema::enrollments(),
				[ 'status' => 'active' ],
				[ 'student_id' => $id, 'status' => 'suspended' ]
			);
		}
		// phpcs:enable
		return false !== $result;
	}

	/**
	 * Permanently deletes a student and cascades across all related child records.
	 *
	 * @param int $id Student ID.
	 * @return bool|WP_Error True on success, WP_Error on error.
	 */
	public function db_force_delete_student( int $id ): bool|WP_Error {
		global $wpdb;

		// 1. Fetch student
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$student = $wpdb->get_row(
			$wpdb->prepare( 'SELECT id, user_id, documents_json FROM %i WHERE id = %d LIMIT 1', Schema::students(), $id ),
			ARRAY_A
		);
		if ( ! $student ) {
			return new WP_Error( 'not_found', __( 'Student not found.', 'codeclove-school-management' ), 404 );
		}

		// 2. Safety check: prevent deleting if there are completed financial payments
		$has_completed_invoices = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM %i WHERE student_id = %d AND status = 'completed' AND deleted_at IS NULL",
				Schema::invoices(),
				$id
			)
		);
		if ( $has_completed_invoices > 0 ) {
			return new WP_Error(
				'codeclove_student_has_financials',
				__( 'Cannot permanently delete student with paid financial invoices. Void or archive financial records first.', 'codeclove-school-management' ),
				400
			);
		}

		// 3. Clean invoices, line items, and payments
		$invoice_ids = $wpdb->get_col(
			$wpdb->prepare( 'SELECT id FROM %i WHERE student_id = %d', Schema::invoices(), $id )
		);
		if ( ! empty( $invoice_ids ) ) {
			$in_placeholders = implode( ',', array_fill( 0, count( $invoice_ids ), '%d' ) );
			// phpcs:disable WordPress.DB.PreparedSQL.NotPrepared
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::line_items() . " WHERE invoice_id IN ($in_placeholders)", ...$invoice_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::payments() . " WHERE invoice_id IN ($in_placeholders)", ...$invoice_ids ) );
			$wpdb->query( $wpdb->prepare( "DELETE FROM " . Schema::invoices() . " WHERE id IN ($in_placeholders)", ...$invoice_ids ) );
			// phpcs:enable
		}
		$wpdb->delete( Schema::payments(), [ 'student_id' => $id ] );

		// 4. Cascade delete across student child tables
		$wpdb->delete( Schema::enrollments(), [ 'student_id' => $id ] );
		$wpdb->delete( Schema::student_guardians(), [ 'student_id' => $id ] );
		$wpdb->delete( Schema::student_subjects(), [ 'student_id' => $id ] );
		$wpdb->delete( Schema::attendance(), [ 'student_id' => $id ] );

		// Optional / module tables
		$registered_tables = Schema::all();
		$opt_tables        = [
			Schema::t( 'exam_marks' ),
			Schema::t( 'student_marks' ),
			Schema::t( 'student_skills' ),
			Schema::t( 'student_term_grades' ),
			Schema::t( 'student_session_grades' ),
			Schema::t( 'issued_certificates' ),
			Schema::t( 'notifications' ),
		];
		foreach ( $opt_tables as $ot ) {
			if ( in_array( $ot, $registered_tables, true ) ) {
				$wpdb->delete( $ot, [ 'student_id' => $id ] );
			}
		}

		// 5. Clean up uploaded attachments
		if ( ! empty( $student['documents_json'] ) ) {
			$docs = json_decode( (string) $student['documents_json'], true );
			if ( is_array( $docs ) ) {
				foreach ( $docs as $d ) {
					$att_id = (int) ( $d['attachment_id'] ?? 0 );
					if ( $att_id > 0 ) {
						DocumentService::delete_attachment_if_unreferenced( $att_id );
					}
				}
			}
		}

		// 6. Delete from students table
		$res = $wpdb->delete( Schema::students(), [ 'id' => $id ] );
		// phpcs:enable

		AuditLogger::log( 'student.permanently_deleted', [ 'student_id' => $id ] );

		return false !== $res;
	}

	/**
	 * Gets all guardians linked to a student.
	 */
	public function db_get_student_guardians( int $student_id ): array {
		global $wpdb;

		// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Student linked guardians query.
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT g.*, sg.relationship, sg.is_primary, sg.is_billing_contact, sg.is_emergency_contact
				FROM %i g
				INNER JOIN %i sg ON sg.guardian_id = g.id
				WHERE sg.student_id = %d AND g.deleted_at IS NULL
				ORDER BY sg.sort_order ASC',
				Schema::guardians(),
				Schema::student_guardians(),
				$student_id
			),
			ARRAY_A
		);

		return is_array( $rows ) ? $rows : [];
	}
	/**
	 * Gets all enrollment records for a student across all academic sessions.
	 *
	 * @param int $student_id
	 * @return array
	 */
	public function db_get_student_enrollments( int $student_id ): array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Student all enrollments query.
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT e.*, s.name as session_name, u.name as unit_name, g.name as group_name 
				FROM %i e 
				JOIN %i s ON s.id = e.academic_session_id 
				JOIN %i u ON u.id = e.academic_unit_id 
				LEFT JOIN %i g ON g.id = e.academic_group_id 
				WHERE e.student_id = %d 
				ORDER BY s.starts_on DESC, e.id DESC',
				Schema::enrollments(),
				Schema::sessions(),
				Schema::units(),
				Schema::groups(),
				$student_id
			),
			ARRAY_A
		);
		// phpcs:enable
		return is_array( $rows ) ? array_map( function( $r ) {
			$r['id']                  = (int) $r['id'];
			$r['student_id']          = (int) $r['student_id'];
			$r['academic_session_id'] = (int) $r['academic_session_id'];
			$r['academic_unit_id']    = (int) $r['academic_unit_id'];
			$r['academic_group_id']   = isset( $r['academic_group_id'] ) ? (int) $r['academic_group_id'] : null;
			return $r;
		}, $rows ) : [];
	}

	/**
	 * Gets subject IDs mapped to a student.
	 */
	private function db_get_student_subject_ids( int $student_id ): array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Student subject IDs query.
		$results = $wpdb->get_col(
			$wpdb->prepare(
				'SELECT subject_id FROM %i WHERE student_id = %d',
				Schema::student_subjects(),
				$student_id
			)
		);

		return is_array( $results ) ? array_map( 'intval', $results ) : [];
	}

	/**
	 * Transfers a student's active enrollment to a different class/section within the same session.
	 *
	 * @param int   $student_id
	 * @param array $args { target_unit_id: int, target_group_id?: int|null, roll_number?: string }
	 * @return array|WP_Error
	 */
	public function transfer_student( int $student_id, array $args ): array|WP_Error {
		global $wpdb;
		$enrollments_table = Schema::enrollments();

		$target_unit_id  = isset( $args['target_unit_id'] ) ? (int) $args['target_unit_id'] : 0;
		$target_group_id = isset( $args['target_group_id'] ) ? (int) $args['target_group_id'] : null;
		$roll_number     = isset( $args['roll_number'] ) ? sanitize_text_field( $args['roll_number'] ) : null;

		if ( ! $target_unit_id ) {
			return new WP_Error( 'codeclove_invalid_unit', __( 'Target class is required.', 'codeclove-school-management' ), 400 );
		}

		// Fetch the student's current active enrollment.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Student active enrollment check for transfer.
		$enrollment = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE student_id = %d AND status = %s ORDER BY id DESC LIMIT 1',
				Schema::enrollments(),
				$student_id,
				'active'
			),
			ARRAY_A
		);

		if ( ! $enrollment ) {
			return new WP_Error( 'codeclove_no_enrollment', __( 'Student has no active enrollment to transfer.', 'codeclove-school-management' ), 404 );
		}

		// Validate target unit belongs to the same session.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Unit session query for transfer validation.
		$unit_session = $wpdb->get_var(
			$wpdb->prepare(
				'SELECT academic_session_id FROM %i WHERE id = %d',
				Schema::units(),
				$target_unit_id
			)
		);
		if ( (int) $unit_session !== (int) $enrollment['academic_session_id'] ) {
			return new WP_Error( 'codeclove_invalid_unit', __( 'Target class must belong to the same academic session as the current enrollment.', 'codeclove-school-management' ), 400 );
		}

		$update_data = [
			'academic_unit_id'  => $target_unit_id,
			'academic_group_id' => $target_group_id ?: null,
			'updated_at'        => gmdate( 'Y-m-d H:i:s' ),
		];

		if ( null !== $roll_number && '' !== $roll_number ) {
			$update_data['roll_number'] = $roll_number;
		}

		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$updated = $wpdb->update(
			$enrollments_table,
			$update_data,
			[ 'id' => (int) $enrollment['id'] ]
		);
		// phpcs:enable

		if ( false === $updated ) {
			return new WP_Error( 'codeclove_transfer_failed', __( 'Failed to update enrollment record.', 'codeclove-school-management' ), 500 );
		}

		$student = $this->get_student( $student_id );
		return $student ?? [];
	}

	/**
	 * Updates the subject mappings for a student.
	 */
	private function db_update_student_subjects( int $student_id, array $subject_ids ): void {
		global $wpdb;
		$table = Schema::student_subjects();

		// 1. Delete existing mappings
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		$wpdb->delete( $table, [ 'student_id' => $student_id ], [ '%d' ] );
		// phpcs:enable

		// 2. Insert new mappings
		foreach ( $subject_ids as $subject_id ) {
			$subject_id = (int) $subject_id;
			if ( $subject_id <= 0 ) {
				continue;
			}

			// phpcs:disable WordPress.DB.DirectDatabaseQuery
			$wpdb->insert(
				$table,
				[
					'student_id' => $student_id,
					'subject_id' => $subject_id,
				],
				[ '%d', '%d' ]
			);
			// phpcs:enable
		}
	}

	/**
	 * Bulk imports students from an array of parsed row payloads.
	 *
	 * ponytail: simple loop over rows reusing create_student validation and database transaction logic.
	 *
	 * @param array $payload
	 * @return array|WP_Error
	 */
	public function import_students_bulk( array $payload ): array|WP_Error {
		if ( empty( $payload['academic_session_id'] ) || empty( $payload['academic_unit_id'] ) ) {
			return new WP_Error( 'validation_failed', __( 'Academic Session and Class Unit are required for bulk import.', 'codeclove-school-management' ), 400 );
		}

		$rows = $payload['rows'] ?? [];
		if ( ! is_array( $rows ) || empty( $rows ) ) {
			return new WP_Error( 'validation_failed', __( 'No student rows provided for import.', 'codeclove-school-management' ), 400 );
		}

		$session_id = (int) $payload['academic_session_id'];
		$unit_id    = (int) $payload['academic_unit_id'];
		$group_id   = ! empty( $payload['academic_group_id'] ) ? (int) $payload['academic_group_id'] : null;

		$imported_count = 0;
		$failed_count   = 0;
		$details        = [];

		foreach ( $rows as $index => $row ) {
			$row_number = $index + 1;
			$normalized = $this->normalize_import_row( (array) $row, $session_id, $unit_id, $group_id );

			$result = $this->create_student( $normalized );

			if ( is_wp_error( $result ) ) {
				$failed_count++;
				$details[] = [
					'row'     => $row_number,
					'name'    => trim( ( $normalized['first_name'] ?? '' ) . ' ' . ( $normalized['last_name'] ?? '' ) ),
					'status'  => 'error',
					'message' => $result->get_error_message(),
				];
			} else {
				$imported_count++;
				$details[] = [
					'row'            => $row_number,
					'student_id'     => $result['id'],
					'student_number' => $result['student_number'],
					'name'           => trim( $result['first_name'] . ' ' . $result['last_name'] ),
					'status'         => 'success',
				];
			}
		}

		return [
			'imported_count' => $imported_count,
			'failed_count'   => $failed_count,
			'details'        => $details,
		];
	}

	/**
	 * Normalizes raw import row keys and aliases for multi-country support.
	 *
	 * ponytail: map common alias variations (US zip / UK postcode / India pincode) without complex schema engines.
	 */
	private function normalize_import_row( array $row, int $session_id, int $unit_id, ?int $group_id ): array {
		$map = [];
		foreach ( $row as $k => $v ) {
			$raw_key          = strtolower( trim( (string) $k ) );
			$norm_key         = trim( (string) preg_replace( '/[\s.-]+/', '_', $raw_key ), '_' );
			$val              = is_string( $v ) ? trim( $v ) : $v;
			$map[ $raw_key ]  = $val;
			$map[ $norm_key ] = $val;
		}

		$clean = [
			'academic_session_id' => $session_id,
			'academic_unit_id'    => $unit_id,
			'academic_group_id'   => $group_id,
		];

		// Student Name
		if ( empty( $map['first_name'] ) && ! empty( $map['student_name'] ) ) {
			$parts               = explode( ' ', (string) $map['student_name'], 2 );
			$clean['first_name'] = $parts[0] ?? '';
			$clean['last_name']  = $parts[1] ?? '';
		} else {
			$clean['first_name']  = $map['first_name'] ?? $map['given_name'] ?? '';
			$clean['middle_name'] = $map['middle_name'] ?? '';
			$clean['last_name']   = $map['last_name'] ?? $map['surname'] ?? $map['family_name'] ?? '';
		}

		$clean['date_of_birth']    = $this->normalize_date( (string) ( $map['date_of_birth'] ?? $map['dob'] ?? '' ) );
		$raw_gender             = preg_replace( '/[-\s]+/', '_', strtolower( trim( (string) ( $map['gender'] ?? $map['sex'] ?? 'male' ) ) ) );
		$gender_aliases         = [
			'm' => 'male', 'male' => 'male',
			'f' => 'female', 'female' => 'female',
			'x' => 'non_binary', 'non_binary' => 'non_binary', 'nonbinary' => 'non_binary',
			'prefer_not_to_say' => 'prefer_not_to_say', 'prefer_not_to_disclose' => 'prefer_not_to_say', 'unspecified' => 'prefer_not_to_say',
			'o' => 'other', 'other' => 'other',
		];
		$clean['gender']        = $gender_aliases[ $raw_gender ] ?? $raw_gender;
		$clean['admission_number'] = $map['admission_number'] ?? $map['admission_no'] ?? $map['adm_no'] ?? '';
		$clean['admission_date']   = $this->normalize_date( (string) ( $map['admission_date'] ?? '' ) );

		// Student direct contact info
		$clean['email'] = $map['student_email'] ?? $map['email'] ?? '';
		$clean['phone'] = $map['student_phone'] ?? $map['phone'] ?? $map['mobile'] ?? '';

		// Father
		if ( empty( $map['father_first_name'] ) && ! empty( $map['father_name'] ) ) {
			$f_parts                    = explode( ' ', (string) $map['father_name'], 2 );
			$clean['father_first_name'] = $f_parts[0] ?? '';
			$clean['father_last_name']  = $f_parts[1] ?? $clean['last_name'];
		} else {
			$clean['father_first_name'] = $map['father_first_name'] ?? '';
			$clean['father_last_name']  = ! empty( $map['father_last_name'] ) ? $map['father_last_name'] : ( ! empty( $clean['father_first_name'] ) ? $clean['last_name'] : '' );
		}
		$clean['father_email'] = $map['father_email'] ?? '';
		$clean['father_phone'] = $map['father_phone'] ?? $map['father_mobile'] ?? '';

		// Mother
		if ( empty( $map['mother_first_name'] ) && ! empty( $map['mother_name'] ) ) {
			$m_parts                    = explode( ' ', (string) $map['mother_name'], 2 );
			$clean['mother_first_name'] = $m_parts[0] ?? '';
			$clean['mother_last_name']  = $m_parts[1] ?? $clean['last_name'];
		} else {
			$clean['mother_first_name'] = $map['mother_first_name'] ?? '';
			$clean['mother_last_name']  = ! empty( $map['mother_last_name'] ) ? $map['mother_last_name'] : ( ! empty( $clean['mother_first_name'] ) ? $clean['last_name'] : '' );
		}
		$clean['mother_email'] = $map['mother_email'] ?? '';
		$clean['mother_phone'] = $map['mother_phone'] ?? $map['mother_mobile'] ?? '';

		// Guardian / Other
		$guardian_name = $map['guardian_first_name'] ?? $map['guardian_name'] ?? $map['primary_guardian'] ?? $map['guardian'] ?? '';
		if ( empty( $map['guardian_first_name'] ) && ! empty( $guardian_name ) ) {
			$g_parts                      = explode( ' ', (string) $guardian_name, 2 );
			$clean['guardian_first_name'] = $g_parts[0] ?? '';
			$clean['guardian_last_name']  = $g_parts[1] ?? ( ! empty( $clean['guardian_first_name'] ) ? $clean['last_name'] : '' );
		} else {
			$clean['guardian_first_name'] = $map['guardian_first_name'] ?? '';
			$clean['guardian_last_name']  = ! empty( $map['guardian_last_name'] ) ? $map['guardian_last_name'] : ( ! empty( $clean['guardian_first_name'] ) ? $clean['last_name'] : '' );
		}
		$clean['guardian_email']      = $map['guardian_email'] ?? '';
		$clean['guardian_phone']      = $map['guardian_phone'] ?? $map['phone'] ?? '';
		$clean['relationship']        = $map['relationship'] ?? 'guardian';

		// Address mapping (US zip, UK postcode, IN pincode)
		$postal = $map['postal_code'] ?? $map['zip_code'] ?? $map['zip'] ?? $map['postcode'] ?? $map['pincode'] ?? '';
		$clean['address']     = $map['address'] ?? $map['street'] ?? '';
		$clean['city']        = $map['city'] ?? $map['town'] ?? '';
		$clean['state']       = $map['state'] ?? $map['province'] ?? $map['county'] ?? '';
		$clean['postal_code'] = $postal;
		$clean['country']     = $map['country'] ?? '';
		$clean['address_json'] = json_encode( [
			'address'     => $clean['address'],
			'city'        => $clean['city'],
			'state'       => $clean['state'],
			'postal_code' => $postal,
			'country'     => $clean['country'],
		] );

		return $clean;
	}
	/**
	 * Normalizes incoming date string to MySQL YYYY-MM-DD format.
	 */
	private function normalize_date( string $date, ?string $preset = null ): string {
		$date = trim( $date );
		if ( empty( $date ) ) {
			return '';
		}
		if ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date ) ) {
			return $date;
		}
		if ( preg_match( '/^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})$/', $date, $m ) ) {
			$part1 = (int) $m[1];
			$part2 = (int) $m[2];
			$year  = (int) $m[3];
			if ( $part2 > 12 && $part1 <= 12 ) {
				return sprintf( '%04d-%02d-%02d', $year, $part1, $part2 );
			}
			if ( $part1 > 12 && $part2 <= 12 ) {
				return sprintf( '%04d-%02d-%02d', $year, $part2, $part1 );
			}
			if ( null === $preset ) {
				$settings = get_option( 'codeclove_settings', [] );
				$preset   = is_array( $settings ) ? (string) ( $settings['education_system']['preset'] ?? '' ) : '';
			}
			if ( 'US' === strtoupper( $preset ) ) {
				return sprintf( '%04d-%02d-%02d', $year, $part1, $part2 );
			}
			return sprintf( '%04d-%02d-%02d', $year, $part2, $part1 );
		}
		$ts = strtotime( $date );
		return $ts ? gmdate( 'Y-m-d', $ts ) : $date;
	}

	/**
	 * Sanitizes an array of student document payloads.
	 *
	 * Ensures each document is an allowed PDF attachment, has a unique ID,
	 * formats the display name with a clean .pdf extension without duplicates,
	 * and includes physical metadata.
	 *
	 * @param mixed $docs Raw documents payload.
	 * @return string JSON-encoded array of sanitized document items.
	 */
	public function sanitize_documents_payload( mixed $docs ): string {
		return DocumentService::sanitize_documents_payload( $docs, 'student' );
	}

	/**
	 * Adds a single document to an existing student's documents collection.
	 *
	 * Non-destructive: appends to existing documents without replacing them.
	 *
	 * @param int   $student_id Student ID.
	 * @param array $document_data Document attributes (attachment_id, name/title, url).
	 * @return array|WP_Error Updated documents array or WP_Error.
	 */
	public function add_student_document( int $student_id, array $document_data ): array|WP_Error {
		global $wpdb;

		$student = $this->db_get_student( $student_id );
		if ( ! $student ) {
			return new WP_Error( 'codeclove_not_found', __( 'Student not found.', 'codeclove-school-management' ), 404 );
		}

		if ( empty( $document_data['attachment_id'] ) ) {
			return new WP_Error( 'codeclove_invalid_document', __( 'Attachment ID is required.', 'codeclove-school-management' ), 400 );
		}

		$sanitized = json_decode( $this->sanitize_documents_payload( [ $document_data ] ), true );
		if ( empty( $sanitized[0] ) ) {
			return new WP_Error( 'codeclove_invalid_file_type', __( 'Only PDF, JPG, and PNG documents are allowed.', 'codeclove-school-management' ), 400 );
		}
		$new_doc = $sanitized[0];

		// Retrieve current documents
		$existing_docs = [];
		if ( ! empty( $student['documents_json'] ) ) {
			$existing_docs = json_decode( (string) $student['documents_json'], true ) ?: [];
		} elseif ( ! empty( $student['documents'] ) && is_array( $student['documents'] ) ) {
			$existing_docs = $student['documents'];
		}

		$existing_docs[] = $new_doc;

		// Persist to database
		$table = Schema::students();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Update custom table.
		$wpdb->update(
			$table,
			[
				'documents_json' => wp_json_encode( $existing_docs ),
				'updated_at'     => current_time( 'mysql', true ),
			],
			[ 'id' => $student_id ],
			[ '%s', '%s' ],
			[ '%d' ]
		);

		AuditLogger::log( 'students.document_added', [
			'student_id'    => $student_id,
			'document_id'   => $new_doc['id'],
			'attachment_id' => (int) $new_doc['attachment_id'],
			'name'          => $new_doc['name'],
		] );

		return $existing_docs;
	}

	/**
	 * Deletes a single document by its unique document ID.
	 *
	 * Non-destructive to other documents: only the matching document is removed.
	 *
	 * @param int    $student_id Student ID.
	 * @param string $doc_id Unique document ID.
	 * @return array|WP_Error Updated documents array or WP_Error.
	 */
	public function delete_student_document( int $student_id, string $doc_id ): array|WP_Error {
		global $wpdb;

		$student = $this->db_get_student( $student_id );
		if ( ! $student ) {
			return new WP_Error( 'codeclove_not_found', __( 'Student not found.', 'codeclove-school-management' ), 404 );
		}

		$existing_docs = [];
		if ( ! empty( $student['documents_json'] ) ) {
			$existing_docs = json_decode( (string) $student['documents_json'], true ) ?: [];
		} elseif ( ! empty( $student['documents'] ) && is_array( $student['documents'] ) ) {
			$existing_docs = $student['documents'];
		}

		$initial_count  = count( $existing_docs );
		$deleted_att_id = 0;
		$filtered_docs  = [];
		foreach ( $existing_docs as $item ) {
			if ( isset( $item['id'] ) && (string) $item['id'] === (string) $doc_id ) {
				$deleted_att_id = (int) ( $item['attachment_id'] ?? 0 );
			} else {
				$filtered_docs[] = $item;
			}
		}

		if ( count( $filtered_docs ) === $initial_count ) {
			return new WP_Error( 'codeclove_not_found', __( 'Document not found.', 'codeclove-school-management' ), 404 );
		}
		// Persist to database
		$table = Schema::students();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Update custom table.
		$wpdb->update(
			$table,
			[
				'documents_json' => wp_json_encode( $filtered_docs ),
				'updated_at'     => current_time( 'mysql', true ),
			],
			[ 'id' => $student_id ],
			[ '%s', '%s' ],
			[ '%d' ]
		);
		if ( $deleted_att_id > 0 ) {
			DocumentService::delete_attachment_if_unreferenced( $deleted_att_id );
		}

		AuditLogger::log( 'students.document_deleted', [
			'student_id'  => $student_id,
			'document_id' => $doc_id,
		] );
		return $filtered_docs;
	}
}
