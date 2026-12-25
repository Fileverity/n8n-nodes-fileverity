import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class FileverityApi implements ICredentialType {
	name = 'fileverityApi';

	displayName = 'Fileverity API';

	icon: Icon = { light: 'file:../icons/fileverity.svg', dark: 'file:../icons/fileverity.dark.svg' };

	documentationUrl = 'https://fileverity.com/en/docs/n8n';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Create a key in the Fileverity Console. A test key (fv_test_…) returns fixed sample results and is never charged.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.fileverity.com/v1',
			url: '/balance',
			method: 'GET',
		},
	};
}
