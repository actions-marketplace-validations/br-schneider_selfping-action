# SelfPing text alert

Text your own phone from a GitHub Actions workflow. Use it to hear about a failed deploy or a finished long job without watching the run.

[SelfPing](https://www.selfping.com) sends texts only to the phone number that created the API key, so there is no recipient to configure and a leaked key cannot text anyone else.

## Usage

Get a text when a job fails:

```yaml
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./deploy.sh
      - name: Text me if the deploy failed
        if: failure()
        uses: br-schneider/selfping-action@v1
        with:
          api-key: ${{ secrets.SELFPING_API_KEY }}
          message: "Deploy failed on ${{ github.ref_name }}. ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}"
```

Get a text either way:

```yaml
      - name: Text me the result
        if: always()
        uses: br-schneider/selfping-action@v1
        with:
          api-key: ${{ secrets.SELFPING_API_KEY }}
          message: "Nightly build: ${{ job.status }}"
```

## Setup

1. Sign in at [selfping.com/dashboard](https://www.selfping.com/dashboard) with your phone number and copy your API key. Free accounts get 10 texts a month, no credit card.
2. In your repository, go to Settings, then Secrets and variables, then Actions, and add a secret named `SELFPING_API_KEY`.

## Inputs

| Name | Required | Description |
| --- | --- | --- |
| `message` | Yes | The text to send. Anything over 1600 characters is trimmed. |
| `api-key` | Yes | Your SelfPing API key. Pass it from a secret. |
| `fail-on-error` | No | Set to `true` to fail the step when the text is not sent. Defaults to `false`. |

## Outputs

| Name | Description |
| --- | --- |
| `sent` | `true` when SelfPing accepted the text, otherwise `false`. |
| `remaining` | Texts left this month. Empty for a key without a monthly limit or when the text was not sent. |
| `error-code` | Why the text was not sent, such as `invalid_key` or `out_of_credits`. Empty when it was sent. |

## Good to know

- A text that fails to send shows as a warning and the step still passes, so a notification never breaks your build. Set `fail-on-error: true` if you would rather it did.
- Each run of the step uses one text. Put `if: failure()` on it to keep routine green runs quiet.
- Secrets are not passed to workflows triggered by pull requests from forks. The step warns and passes when the key is missing.
- Short texts read best on a lock screen. Lead with what happened and include the link to the run.
- It runs on Linux, macOS and Windows runners and has no dependencies.

## Other ways to send

The same API has [a Python package](https://pypi.org/project/selfping/), [an npm package](https://www.npmjs.com/package/selfping) and plain HTTP. The full reference is at [selfping.com/docs](https://www.selfping.com/docs).
