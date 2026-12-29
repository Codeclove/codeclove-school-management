<?php
/**
 * Deactivation Feedback Survey.
 *
 * Intercepts plugin deactivation on plugins.php / plugins-network.php to collect
 * voluntary, WP.org-compliant deactivation insights before deactivation.
 *
 * @package CodeClove\Modules\Settings
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings;

use CodeClove\Modules\Settings\DeactivationFeedback\AjaxOutcome;
use CodeClove\Modules\Settings\DeactivationFeedback\AnalyticsTransportPort;
use CodeClove\Modules\Settings\DeactivationFeedback\ClockPort;
use CodeClove\Modules\Settings\DeactivationFeedback\IdGeneratorPort;
use CodeClove\Modules\Settings\DeactivationFeedback\ProductContextPort;
use CodeClove\Modules\Settings\DeactivationFeedback\RuntimeFlagsPort;
use CodeClove\Modules\Settings\DeactivationFeedback\SchoolManagementContextAdapter;
use CodeClove\Modules\Settings\DeactivationFeedback\WpRemotePostTransport;

// Prevent direct file access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class DeactivationFeedback
 *
 * Deep module encapsulating the deactivation survey lifecycle, local environment
 * classification, lazy pseudonymous install ID generation, and strict payload dispatch.
 */
final class DeactivationFeedback {

	public const ENDPOINT_URL      = 'https://analytics.codeclove.com/v1/plugins/codeclove-school-management/deactivations';
	public const PRODUCT_TYPE      = 'plugins';
	public const PRODUCT_SLUG      = 'codeclove-school-management';
	public const OPTION_PREFIX     = 'codeclove';
	public const INSTALL_ID_OPTION = 'codeclove_anon_install_id';
	public const SNOOZE_OPTION     = 'codeclove_feedback_snooze_until';
	public const HANDLE_PREFIX     = 'ccsm';
	public const ASSET_HANDLE      = 'ccsm-deactivation-feedback';
	public const AJAX_ACTION       = 'ccsm_deactivate_feedback';
	public const NONCE_ACTION      = 'ccsm_deactivate_feedback';
	public const CONSENT_VERSION   = '2026-12-29';
	public const MAX_COMMENT_CHARS = 1000;
	public const SNOOZE_SECONDS    = 604800; // 7 days.
	public const PRIVACY_URL       = 'https://codeclove.com/privacy-policy/';

	/**
	 * Canonical reason catalog matching contract.json (school_erp profile).
	 *
	 * @var array<string, array{allows_contact: bool, sub_topics: array<int, string>}>
	 */
	public const REASONS = [
		'temporary'               => [
			'allows_contact' => false,
			'sub_topics'     => [],
		],
		'setup_difficulty'        => [
			'allows_contact' => true,
			'sub_topics'     => [ 'school_profile', 'classes_year', 'csv_import', 'fees_invoices', 'portal_pages', 'roles' ],
		],
		'missing_feature'         => [
			'allows_contact' => true,
			'sub_topics'     => [ 'exams_reports', 'online_payments', 'sms_whatsapp', 'timetable', 'transport_hostel' ],
		],
		'language_or_country'     => [
			'allows_contact' => true,
			'sub_topics'     => [ 'language_rtl', 'curriculum_grading', 'currency_gateway' ],
		],
		'bug_or_conflict'         => [
			'allows_contact' => true,
			'sub_topics'     => [ 'error_broken_ui', 'plugin_conflict', 'too_slow', 'admissions_portal' ],
		],
		'switching_or_evaluating' => [
			'allows_contact' => true,
			'sub_topics'     => [ 'just_testing', 'switching_saas', 'switching_wp_plugin' ],
		],
		'other'                   => [
			'allows_contact' => true,
			'sub_topics'     => [],
		],
	];

	private const LOCAL_EXACT_HOSTS = [
		'localhost',
		'127.0.0.1',
		'::1',
		'0.0.0.0',
	];

	private const LOCAL_HOST_SUFFIXES = [
		'.local',
		'.test',
		'.localhost',
		'.ddev.site',
		'.lndo.site',
		'.localwp.com',
		'.nip.io',
		'.sslip.io',
		'.invalid',
	];

	private const DISPOSABLE_FREE_SUFFIXES = [
		'.unaux.com',
		'.epizy.com',
		'.infinityfreeapp.com',
		'.42web.io',
		'.rf.gd',
		'.wuaze.com',
		'.000webhostapp.com',
		'.freevar.com',
		'.likesyou.org',
		'.totalh.net',
		'.great-site.net',
		'.lovestoblog.com',
		'.ct.ws',
		'.myartsonline.com',
		'.atwebpages.com',
		'.hstn.me',
		'.kesug.com',
		'.mydiscussion.net',
		'.free.nf',
	];

	private const STAGING_HOST_SUFFIXES = [
		'.wpstagecoach.com',
		'.cloudwaysapps.com',
		'.pantheonsite.io',
		'.wpengine.com',
		'.wpenginepowered.com',
		'.kinsta.cloud',
		'.instawp.xyz',
		'.tastewp.com',
		'.flywheelsites.com',
		'.sg-host.com',
	];

	private const DEVELOPMENT_HOST_PREFIXES = [
		'dev.',
	];

	private const STAGING_HOST_PREFIXES = [
		'staging.',
		'stage.',
		'stg.',
		'test.',
		'uat.',
		'sandbox.',
		'demo.',
	];

	/**
	 * Constructor.
	 *
	 * @param AnalyticsTransportPort $transport         Outbound HTTP adapter.
	 * @param ClockPort              $clock             Clock adapter.
	 * @param IdGeneratorPort        $ids               UUIDv4 generator adapter.
	 * @param RuntimeFlagsPort       $flags             Runtime flags adapter.
	 * @param ProductContextPort     $context           Read-only context adapter.
	 * @param string                 $install_id_option Option name for lazy install UUID.
	 * @param string                 $snooze_option     Option name for 7-day snooze timestamp.
	 */
	public function __construct(
		private readonly AnalyticsTransportPort $transport,
		private readonly ClockPort $clock,
		private readonly IdGeneratorPort $ids,
		private readonly RuntimeFlagsPort $flags,
		private readonly ProductContextPort $context,
		private readonly string $install_id_option = self::INSTALL_ID_OPTION,
		private readonly string $snooze_option = self::SNOOZE_OPTION
	) {}

	/**
	 * Builds the production instance wired to WordPress adapters.
	 */
	public static function defaultInstance(): self {
		$clock = new class() implements ClockPort {
			public function now(): int {
				return time();
			}
		};

		$ids = new class() implements IdGeneratorPort {
			public function uuidV4(): string {
				return wp_generate_uuid4();
			}
		};

		$flags = new class() implements RuntimeFlagsPort {
			public function isWpCli(): bool {
				return defined( 'WP_CLI' ) && WP_CLI;
			}

			public function isPro(): bool {
				return defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO;
			}

			public function environmentType(): string {
				return function_exists( 'wp_get_environment_type' ) ? (string) wp_get_environment_type() : 'production';
			}

			public function homeUrl(): string {
				return (string) home_url();
			}
		};

		return new self(
			new WpRemotePostTransport(),
			$clock,
			$ids,
			$flags,
			new SchoolManagementContextAdapter( $clock ),
			self::INSTALL_ID_OPTION,
			self::SNOOZE_OPTION
		);
	}

	/**
	 * Registers WordPress hooks for the Free-edition deactivation survey.
	 */
	public static function register(): void {
		if ( ( defined( 'CODECLOVE_IS_PRO' ) && CODECLOVE_IS_PRO ) || ( defined( 'WP_CLI' ) && WP_CLI ) ) {
			return;
		}

		add_action( 'admin_enqueue_scripts', [ __CLASS__, 'enqueue_assets' ] );
		add_action( 'admin_footer-plugins.php', [ __CLASS__, 'render_modal' ] );
		add_action( 'admin_footer-plugins-network.php', [ __CLASS__, 'render_modal' ] );
		add_action( 'wp_ajax_' . self::AJAX_ACTION, [ __CLASS__, 'handle_ajax' ] );
	}

	/**
	 * Unconditionally cleans up survey options on plugin deletion.
	 *
	 * Call above any delete_data_on_uninstall or Pro guard in uninstall.php.
	 *
	 * @param string $install_id_option Install ID option name.
	 * @param string $snooze_option     Snooze timestamp option name.
	 */
	public static function uninstall(
		string $install_id_option = self::INSTALL_ID_OPTION,
		string $snooze_option = self::SNOOZE_OPTION
	): void {
		delete_option( $install_id_option );
		delete_option( $snooze_option );

		if ( function_exists( 'is_multisite' ) && is_multisite() ) {
			delete_site_option( $install_id_option );
			delete_site_option( $snooze_option );
		}
	}

	/**
	 * Enqueues modal CSS/JS strictly on plugins.php and plugins-network.php.
	 *
	 * @param string $hook_suffix Current admin screen hook suffix.
	 */
	public static function enqueue_assets( string $hook_suffix ): void {
		if ( 'plugins.php' !== $hook_suffix && 'plugins-network.php' !== $hook_suffix ) {
			return;
		}

		if ( ! self::defaultInstance()->canDisplay() ) {
			return;
		}

		$base_url = defined( 'CODECLOVE_URL' ) ? (string) CODECLOVE_URL : plugin_dir_url( dirname( __DIR__, 2 ) . '/codeclove-school-management.php' );
		$version  = defined( 'CODECLOVE_VERSION' ) ? (string) CODECLOVE_VERSION : '1.0.0';

		// Logical CSS properties handle RTL natively without a separate -rtl.css file.
		wp_enqueue_style(
			self::ASSET_HANDLE,
			$base_url . 'assets/css/deactivation-feedback.css',
			[],
			$version
		);

		wp_enqueue_script(
			self::ASSET_HANDLE,
			$base_url . 'assets/js/deactivation-feedback.js',
			[],
			$version,
			[
				'in_footer' => true,
				'strategy'  => 'defer',
			]
		);
	}

	/**
	 * WordPress AJAX entry point wrapping pure handleSubmission().
	 */
	public static function handle_ajax(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified inside handleSubmission().
		$outcome = self::defaultInstance()->handleSubmission( $_POST );

		if ( $outcome->success ) {
			wp_send_json_success( $outcome->data, $outcome->status );
		}

		wp_send_json_error( $outcome->data, $outcome->status );
	}

	/**
	 * Pure submission handler returning an AjaxOutcome without calling wp_die().
	 *
	 * @param array<string, mixed> $post Raw POST array.
	 */
	public function handleSubmission( array $post ): AjaxOutcome {
		if ( $this->flags->isPro() || $this->flags->isWpCli() ) {
			return AjaxOutcome::error( __( 'Survey disabled in this environment.', 'codeclove-school-management' ), 403 );
		}

		$nonce = ( isset( $post['nonce'] ) && is_string( $post['nonce'] ) ) ? sanitize_text_field( wp_unslash( $post['nonce'] ) ) : '';
		if ( '' === $nonce || false === wp_verify_nonce( $nonce, self::NONCE_ACTION ) ) {
			return AjaxOutcome::error( __( 'Invalid security token', 'codeclove-school-management' ), 403 );
		}

		if ( ! current_user_can( 'deactivate_plugin', self::pluginBasename() ) ) {
			return AjaxOutcome::error( __( 'Unauthorized', 'codeclove-school-management' ), 403 );
		}

		$reason = ( isset( $post['reason'] ) && is_string( $post['reason'] ) ) ? sanitize_key( wp_unslash( $post['reason'] ) ) : '';
		if ( ! isset( self::REASONS[ $reason ] ) ) {
			return AjaxOutcome::error( __( 'Invalid reason', 'codeclove-school-management' ), 400 );
		}

		$snooze = ! empty( $post['snooze'] );
		if ( 'temporary' === $reason && $snooze ) {
			update_option( $this->snooze_option, $this->clock->now() + self::SNOOZE_SECONDS, false );
			return AjaxOutcome::success(
				[
					'snoozed'    => true,
					'dispatched' => false,
				]
			);
		}

		$env_type = self::classifyEnvironment( $this->flags->environmentType(), $this->flags->homeUrl() );
		if ( 'local' === $env_type || 'development' === $env_type ) {
			return AjaxOutcome::success(
				[
					'dropped'    => true,
					'env_type'   => $env_type,
					'dispatched' => false,
				]
			);
		}

		$rule          = self::REASONS[ $reason ];
		$raw_sub_topic = ( isset( $post['sub_topic'] ) && is_string( $post['sub_topic'] ) ) ? sanitize_key( wp_unslash( $post['sub_topic'] ) ) : '';
		if ( '' !== $raw_sub_topic && ! in_array( $raw_sub_topic, $rule['sub_topics'], true ) ) {
			return AjaxOutcome::error( __( 'Invalid sub-topic for selected reason.', 'codeclove-school-management' ), 400 );
		}
		$sub_topic = '' !== $raw_sub_topic ? $raw_sub_topic : null;

		$raw_comment = ( isset( $post['comment'] ) && is_string( $post['comment'] ) ) ? wp_unslash( $post['comment'] ) : '';
		$comment     = self::sanitizeComment( $raw_comment );

		$consent_contact = 0;
		$consent_version = null;
		$contact_email   = null;
		$site_domain     = null;

		if ( $rule['allows_contact'] && ! empty( $post['consent_contact'] ) ) {
			$raw_email  = ( isset( $post['contact_email'] ) && is_string( $post['contact_email'] ) ) ? sanitize_email( wp_unslash( $post['contact_email'] ) ) : '';
			$valid_mail = ( '' !== $raw_email && is_email( $raw_email ) ) ? $raw_email : '';

			$raw_domain   = ( isset( $post['site_domain'] ) && is_string( $post['site_domain'] ) ) ? wp_unslash( $post['site_domain'] ) : '';
			$valid_domain = self::normalizeDomain( $raw_domain );

			if ( '' !== $valid_mail || '' !== $valid_domain ) {
				$consent_contact = 1;
				$consent_version = self::CONSENT_VERSION;
				$contact_email   = '' !== $valid_mail ? $valid_mail : null;
				$site_domain     = '' !== $valid_domain ? $valid_domain : null;
			}
		}

		// Lazily mint pseudonymous random per-install UUID ONLY after valid non-snoozed non-local Submit.
		$install_uid = $this->resolveOrCreateInstallId();
		$ctx         = $this->context->readContext();

		$payload = [
			'product_type'       => self::PRODUCT_TYPE,
			'product_slug'       => self::PRODUCT_SLUG,
			'edition'            => $ctx['edition'],
			'plugin_version'     => $ctx['plugin_version'],
			'db_version'         => $ctx['db_version'],
			'install_uid'        => $install_uid,
			'reason'             => $reason,
			'sub_topic'          => $sub_topic,
			'comment'            => $comment,
			'env_type'           => $env_type,
			'install_age_bucket' => $ctx['install_age_bucket'],
			'onboarding_status'  => $ctx['onboarding_status'],
			'demo_data_loaded'   => $ctx['demo_data_loaded'],
			'scale_bucket'       => $ctx['scale_bucket'],
			'preset_code'        => $ctx['preset_code'],
			'preset_customized'  => $ctx['preset_customized'],
			'wp_version'         => $ctx['wp_version'],
			'php_minor'          => $ctx['php_minor'],
			'site_lang'          => $ctx['site_lang'],
			'is_rtl'             => $ctx['is_rtl'],
			'is_multisite'       => $ctx['is_multisite'],
			'consent_contact'    => $consent_contact,
			'consent_version'    => $consent_version,
			'site_domain'        => $site_domain,
			'contact_email'      => $contact_email,
		];

		if ( ! empty( $ctx['context_ext'] ) ) {
			$payload['context_ext'] = $ctx['context_ext'];
		}

		$filtered_url = (string) apply_filters( 'codeclove_deactivation_api_url', self::ENDPOINT_URL );
		$receiver_url = str_starts_with( $filtered_url, 'https://' )
			? $filtered_url
			: self::ENDPOINT_URL;

		$this->transport->send( $receiver_url, $payload );

		do_action( 'codeclove_deactivation_feedback_sent', $payload );

		return AjaxOutcome::success(
			[
				'dispatched' => true,
				'env_type'   => $env_type,
			]
		);
	}

	/**
	 * Classifies site environment locally so home_url() never leaves the server.
	 *
	 * @param string $wp_env_type Output of wp_get_environment_type().
	 * @param string $home_url    Output of home_url().
	 */
	public static function classifyEnvironment( string $wp_env_type, string $home_url ): string {
		$host = strtolower( (string) wp_parse_url( $home_url, PHP_URL_HOST ) );
		$host = trim( $host, '[]' );

		if ( '' !== $host ) {
			if ( in_array( $host, self::LOCAL_EXACT_HOSTS, true ) ) {
				return 'local';
			}
			foreach ( self::LOCAL_HOST_SUFFIXES as $suffix ) {
				if ( str_ends_with( $host, $suffix ) ) {
					return 'local';
				}
			}
		}

		$env = strtolower( trim( $wp_env_type ) );
		if ( 'local' === $env ) {
			return 'local';
		}
		if ( 'development' === $env ) {
			return 'development';
		}
		if ( '' !== $host ) {
			foreach ( self::DEVELOPMENT_HOST_PREFIXES as $prefix ) {
				if ( str_starts_with( $host, $prefix ) ) {
					return 'development';
				}
			}
			if ( str_contains( $host, '.dev.' ) ) {
				return 'development';
			}
		}

		if ( '' !== $host ) {
			foreach ( self::DISPOSABLE_FREE_SUFFIXES as $suffix ) {
				if ( str_ends_with( $host, $suffix ) ) {
					return 'disposable_free';
				}
			}
			if ( 1 === preg_match( '/\.byethost\d+\.com$/', $host ) ) {
				return 'disposable_free';
			}
		}

		if ( 'staging' === $env ) {
			return 'staging';
		}

		if ( '' !== $host ) {
			foreach ( self::STAGING_HOST_SUFFIXES as $suffix ) {
				if ( str_ends_with( $host, $suffix ) ) {
					return 'staging';
				}
			}
			foreach ( self::STAGING_HOST_PREFIXES as $prefix ) {
				if ( str_starts_with( $host, $prefix ) ) {
					return 'staging';
				}
			}
		}

		return 'production';
	}

	/**
	 * Renders the native <dialog> markup with data-config (zero window globals).
	 */
	public static function render_modal(): void {
		echo self::defaultInstance()->renderModalHtml(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped inside renderModalHtml().
	}

	/**
	 * Pure instance renderer honoring injected flags, clock, and snooze option.
	 */
	public function renderModalHtml(): string {
		if ( ! $this->canDisplay() ) {
			return '';
		}

		$reason_labels = self::reasonLabels();
		$chip_labels   = self::subTopicLabels();
		$placeholders  = [
			'setup_difficulty'        => __( 'Which setup step got in the way? (optional)', 'codeclove-school-management' ),
			'missing_feature'         => __( 'Which feature do you need? (optional)', 'codeclove-school-management' ),
			'language_or_country'     => __( 'Which language, country, or curriculum? (optional)', 'codeclove-school-management' ),
			'bug_or_conflict'         => __( 'What happened or which plugin conflicted? (optional)', 'codeclove-school-management' ),
			'switching_or_evaluating' => __( 'Which tool are you comparing or moving to? (optional)', 'codeclove-school-management' ),
			'other'                   => __( 'Please share any details (optional)', 'codeclove-school-management' ),
		];

		$config = [
			'productSlug'    => self::PRODUCT_SLUG,
			'ajaxUrl'        => admin_url( 'admin-ajax.php' ),
			'action'         => self::AJAX_ACTION,
			'nonce'          => wp_create_nonce( self::NONCE_ACTION ),
			'maxComment'     => self::MAX_COMMENT_CHARS,
			'placeholders'   => $placeholders,
			'submittingText' => __( 'Deactivating...', 'codeclove-school-management' ),
			'timeoutMs'      => 1500,
			'reasons'        => self::REASONS,
		];

		$encoded_config = wp_json_encode( $config );
		ob_start();
		?>
		<dialog
			id="ccsm-df-dialog"
			class="ccsm-df-dialog"
			aria-labelledby="ccsm-df-title"
			aria-describedby="ccsm-df-desc"
			data-config="<?php echo esc_attr( false !== $encoded_config ? $encoded_config : '{}' ); ?>"
		>
			<div class="ccsm-df-surface">
				<button
					type="button"
					class="ccsm-df-close"
					data-ccsm-df="close"
					aria-label="<?php esc_attr_e( 'Close', 'codeclove-school-management' ); ?>"
				>&times;</button>

				<header class="ccsm-df-header">
					<h2 id="ccsm-df-title" class="ccsm-df-title">
						<?php esc_html_e( 'Quick Feedback', 'codeclove-school-management' ); ?>
					</h2>
					<p id="ccsm-df-desc" class="ccsm-df-desc">
						<?php esc_html_e( 'If you have a moment, tell us why you are deactivating:', 'codeclove-school-management' ); ?>
					</p>
				</header>

				<form class="ccsm-df-form" data-ccsm-df="form" novalidate>
					<fieldset class="ccsm-df-reasons">
						<legend class="screen-reader-text">
							<?php esc_html_e( 'Reason for deactivating', 'codeclove-school-management' ); ?>
						</legend>
						<?php foreach ( self::REASONS as $reason_key => $meta ) : ?>
							<div class="ccsm-df-reason-item" data-reason-item="<?php echo esc_attr( $reason_key ); ?>">
								<label class="ccsm-df-reason-label">
									<input
										type="radio"
										name="ccsm_df_reason"
										value="<?php echo esc_attr( $reason_key ); ?>"
									>
									<span><?php echo esc_html( $reason_labels[ $reason_key ] ?? $reason_key ); ?></span>
								</label>

								<?php if ( ! empty( $meta['sub_topics'] ) ) : ?>
									<div class="ccsm-df-chips" data-chips-for="<?php echo esc_attr( $reason_key ); ?>" hidden>
										<?php foreach ( $meta['sub_topics'] as $topic_key ) : ?>
											<button
												type="button"
												class="ccsm-df-chip"
												data-sub-topic="<?php echo esc_attr( $topic_key ); ?>"
												aria-pressed="false"
											>
												<?php echo esc_html( $chip_labels[ $topic_key ] ?? $topic_key ); ?>
											</button>
										<?php endforeach; ?>
									</div>
								<?php endif; ?>

								<?php if ( 'setup_difficulty' === $reason_key ) : ?>
									<p class="ccsm-df-help" data-help-for="setup_difficulty" hidden>
										<a href="<?php echo esc_url( admin_url( 'admin.php?page=codeclove-school-management#/onboarding' ) ); ?>">
											<?php esc_html_e( 'Resume Setup Wizard →', 'codeclove-school-management' ); ?>
										</a>
									</p>
								<?php elseif ( 'bug_or_conflict' === $reason_key ) : ?>
									<p class="ccsm-df-help" data-help-for="bug_or_conflict" hidden>
										<a href="https://wordpress.org/support/plugin/codeclove-school-management/" target="_blank" rel="noopener noreferrer">
											<?php esc_html_e( 'Get support on WordPress.org →', 'codeclove-school-management' ); ?>
										</a>
									</p>
								<?php endif; ?>

								<?php if ( 'temporary' === $reason_key ) : ?>
									<label class="ccsm-df-snooze" data-ccsm-df="snooze-wrap" hidden>
										<input type="checkbox" name="ccsm_df_snooze" value="1">
										<span><?php esc_html_e( 'Snooze this survey for 7 days', 'codeclove-school-management' ); ?></span>
									</label>
								<?php endif; ?>
							</div>
						<?php endforeach; ?>
					</fieldset>

					<div class="ccsm-df-detail-wrap" data-ccsm-df="detail-wrap" hidden>
						<label class="screen-reader-text" for="ccsm-df-comment">
							<?php esc_html_e( 'Additional details (optional)', 'codeclove-school-management' ); ?>
						</label>
						<textarea
							id="ccsm-df-comment"
							class="ccsm-df-textarea"
							rows="2"
							maxlength="<?php echo esc_attr( (string) self::MAX_COMMENT_CHARS ); ?>"
						></textarea>
					</div>

					<div class="ccsm-df-contact-wrap" data-ccsm-df="contact-wrap" hidden>
						<label class="ccsm-df-consent-label">
							<input type="checkbox" name="ccsm_df_consent_contact" value="1" data-ccsm-df="consent-toggle">
							<span><?php esc_html_e( 'You may contact me about this issue (optional)', 'codeclove-school-management' ); ?></span>
						</label>
						<div class="ccsm-df-contact-fields" data-ccsm-df="contact-fields" hidden>
							<input
								type="email"
								class="ccsm-df-input"
								name="ccsm_df_contact_email"
								autocomplete="email"
								placeholder="<?php esc_attr_e( 'Email address (optional)', 'codeclove-school-management' ); ?>"
							>
							<input
								type="text"
								class="ccsm-df-input"
								name="ccsm_df_site_domain"
								autocomplete="off"
								placeholder="<?php esc_attr_e( 'Site domain, e.g. myschool.org (optional)', 'codeclove-school-management' ); ?>"
							>
						</div>
					</div>

					<p class="ccsm-df-privacy">
						<?php
						printf(
							/* translators: %s: privacy policy link */
							esc_html__( 'Submitting sends your reason, plugin/WP/PHP version, language, environment category, setup counts, and a pseudonymous random install ID (keyed hash) to CodeClove. No site URL or email is sent unless you opt in above. %s', 'codeclove-school-management' ),
							'<a href="' . esc_url( self::PRIVACY_URL ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Privacy Policy', 'codeclove-school-management' ) . '</a>'
						);
						?>
					</p>

					<p class="ccsm-df-status screen-reader-text" role="status" aria-live="polite" data-ccsm-df="status"></p>

					<footer class="ccsm-df-footer">
						<button type="button" class="ccsm-df-cancel" data-ccsm-df="cancel">
							<?php esc_html_e( 'Cancel', 'codeclove-school-management' ); ?>
						</button>
						<div class="ccsm-df-actions">
							<button type="button" class="button button-secondary" data-ccsm-df="skip">
								<?php esc_html_e( 'Skip & Deactivate', 'codeclove-school-management' ); ?>
							</button>
							<button type="submit" class="button button-primary" data-ccsm-df="submit" disabled>
								<?php esc_html_e( 'Submit & Deactivate', 'codeclove-school-management' ); ?>
							</button>
						</div>
					</footer>
				</form>
			</div>
		</dialog>
		<?php
		return (string) ob_get_clean();
	}

	/**
	 * Resolves or lazily creates the pseudonymous random install UUIDv4.
	 */
	private function resolveOrCreateInstallId(): string {
		$existing = (string) get_option( $this->install_id_option, '' );
		if ( self::isValidInstallId( $existing ) ) {
			return $existing;
		}

		$uid = $this->ids->uuidV4();
		if ( ! self::isValidInstallId( $uid ) ) {
			$uid = wp_generate_uuid4();
		}

		update_option( $this->install_id_option, $uid, false );
		return $uid;
	}

	/**
	 * Validates the stored or generated install UUID format.
	 *
	 * @param string $id Candidate install identifier.
	 */
	private static function isValidInstallId( string $id ): bool {
		return 1 === preg_match( '/^[0-9A-Za-z-]{16,128}$/', $id );
	}

	/**
	 * Checks whether this instance may render or enqueue the survey.
	 */
	public function canDisplay(): bool {
		if ( $this->flags->isPro() || $this->flags->isWpCli() ) {
			return false;
		}

		if ( ! current_user_can( 'deactivate_plugin', self::pluginBasename() ) ) {
			return false;
		}

		$snoozed_until = (int) get_option( $this->snooze_option, 0 );
		return $snoozed_until <= $this->clock->now();
	}

	/**
	 * Returns plugin basename for deactivate_plugin capability checks.
	 */
	private static function pluginBasename(): string {
		if ( defined( 'CODECLOVE_BASENAME' ) ) {
			return (string) CODECLOVE_BASENAME;
		}

		return self::PRODUCT_SLUG . '/' . self::PRODUCT_SLUG . '.php';
	}

	/**
	 * Strips tags/control bytes (preserving newlines & UTF-8 emojis) and truncates safely.
	 *
	 * @param string $raw Raw user comment.
	 */
	private static function sanitizeComment( string $raw ): ?string {
		$clean = wp_strip_all_tags( $raw );
		$clean = (string) preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $clean );
		$clean = trim( $clean );

		if ( '' === $clean ) {
			return null;
		}

		if ( function_exists( 'mb_substr' ) ) {
			$clean = mb_substr( $clean, 0, self::MAX_COMMENT_CHARS, 'UTF-8' );
		} else {
			$clean = substr( $clean, 0, self::MAX_COMMENT_CHARS );
		}

		$clean = trim( $clean );
		return '' !== $clean ? $clean : null;
	}

	/**
	 * Normalizes and validates an opt-in site domain.
	 *
	 * @param string $raw User-entered domain or URL.
	 */
	private static function normalizeDomain( string $raw ): string {
		$domain = strtolower( trim( $raw ) );
		if ( '' === $domain ) {
			return '';
		}

		$domain = (string) preg_replace( '#^https?://#', '', $domain );
		$domain = (string) strtok( $domain, '/?#' );
		$domain = (string) preg_replace( '/:\d+$/', '', $domain );
		$domain = (string) preg_replace( '/^www\./', '', $domain );

		if ( strlen( $domain ) > 255 || 1 !== preg_match( '/^[a-z0-9.-]+\.[a-z]{2,}$/', $domain ) ) {
			return '';
		}

		return $domain;
	}

	/**
	 * Translatable labels for canonical reasons (plain & for GlotPress).
	 *
	 * @return array<string, string>
	 */
	private static function reasonLabels(): array {
		return [
			'temporary'               => __( 'Temporary deactivation / troubleshooting', 'codeclove-school-management' ),
			'setup_difficulty'        => __( 'Difficulty setting it up', 'codeclove-school-management' ),
			'missing_feature'         => __( 'Missing a feature I need', 'codeclove-school-management' ),
			'language_or_country'     => __( 'Language, country, or curriculum not supported', 'codeclove-school-management' ),
			'bug_or_conflict'         => __( 'Bug, slow performance, or plugin conflict', 'codeclove-school-management' ),
			'switching_or_evaluating' => __( 'Just testing or switching to another solution', 'codeclove-school-management' ),
			'other'                   => __( 'Other', 'codeclove-school-management' ),
		];
	}

	/**
	 * Translatable labels for optional 1-click sub-topic chips.
	 *
	 * @return array<string, string>
	 */
	private static function subTopicLabels(): array {
		return [
			'school_profile'      => __( 'School profile', 'codeclove-school-management' ),
			'classes_year'        => __( 'Classes & year', 'codeclove-school-management' ),
			'csv_import'          => __( 'CSV import', 'codeclove-school-management' ),
			'fees_invoices'       => __( 'Fees & invoices', 'codeclove-school-management' ),
			'portal_pages'        => __( 'Portal pages', 'codeclove-school-management' ),
			'roles'               => __( 'Roles & access', 'codeclove-school-management' ),
			'exams_reports'       => __( 'Exams & reports', 'codeclove-school-management' ),
			'online_payments'     => __( 'Online payments', 'codeclove-school-management' ),
			'sms_whatsapp'        => __( 'SMS / WhatsApp', 'codeclove-school-management' ),
			'timetable'           => __( 'Timetable', 'codeclove-school-management' ),
			'transport_hostel'    => __( 'Transport / hostel', 'codeclove-school-management' ),
			'language_rtl'        => __( 'Language / RTL', 'codeclove-school-management' ),
			'curriculum_grading'  => __( 'Curriculum & grading', 'codeclove-school-management' ),
			'currency_gateway'    => __( 'Currency / gateway', 'codeclove-school-management' ),
			'error_broken_ui'     => __( 'Error / broken UI', 'codeclove-school-management' ),
			'plugin_conflict'     => __( 'Plugin conflict', 'codeclove-school-management' ),
			'too_slow'            => __( 'Too slow', 'codeclove-school-management' ),
			'admissions_portal'   => __( 'Admissions / portal', 'codeclove-school-management' ),
			'just_testing'        => __( 'Just testing', 'codeclove-school-management' ),
			'switching_saas'      => __( 'Switching to SaaS', 'codeclove-school-management' ),
			'switching_wp_plugin' => __( 'Switching WP plugin', 'codeclove-school-management' ),
		];
	}
}
