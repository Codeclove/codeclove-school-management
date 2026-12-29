<?php
/**
 * Pure return value for deactivation feedback AJAX submissions.
 *
 * @package CodeClove\Modules\Settings\DeactivationFeedback
 */

declare( strict_types=1 );

namespace CodeClove\Modules\Settings\DeactivationFeedback;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Immutable outcome value object returned by DeactivationFeedback::handleSubmission().
 */
final class AjaxOutcome {

	/**
	 * Constructor.
	 *
	 * @param bool                 $success Whether submission succeeded.
	 * @param int                  $status  HTTP status code to send.
	 * @param array<string, mixed> $data    JSON response payload.
	 */
	public function __construct(
		public readonly bool $success,
		public readonly int $status,
		public readonly array $data = []
	) {}

	/**
	 * Creates a successful outcome.
	 *
	 * @param array<string, mixed> $data Response payload.
	 */
	public static function success( array $data = [], int $status = 200 ): self {
		return new self( true, $status, $data );
	}

	/**
	 * Creates an error outcome.
	 *
	 * @param string               $message Error message.
	 * @param int                  $status  HTTP status code.
	 * @param array<string, mixed> $extra   Additional response fields.
	 */
	public static function error( string $message, int $status = 400, array $extra = [] ): self {
		return new self( false, $status, array_merge( [ 'message' => $message ], $extra ) );
	}
}
