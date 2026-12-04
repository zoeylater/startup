function getHttpErrorMessage(status, fallbackMessage) {
  if (status >= 500) {
    return `The TuneCatcher backend is unavailable (HTTP ${status}). Check that it is running, then retry.`;
  }
  return `${fallbackMessage} (HTTP ${status}).`;
}

export async function readApiResponse(response, fallbackMessage) {
  const responseBody = await response.text();
  let data = null;

  if (!responseBody) {
    if (response.status === 204) {
      return null;
    }
    if (!response.ok) {
      throw new Error(getHttpErrorMessage(response.status, fallbackMessage));
    }
    throw new Error(`The server returned an empty response (HTTP ${response.status}).`);
  }

  try {
    data = JSON.parse(responseBody);
  } catch {
    if (!response.ok) {
      throw new Error(getHttpErrorMessage(response.status, fallbackMessage));
    }
    throw new Error(`The server returned an invalid response (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(
      data?.msg || getHttpErrorMessage(response.status, fallbackMessage),
    );
  }

  return data;
}

export function getApiErrorMessage(error, fallbackMessage) {
  if (error instanceof TypeError) {
    return 'Can’t reach the TuneCatcher backend. Check that it is running, then retry.';
  }
  return error instanceof Error ? error.message : fallbackMessage;
}
