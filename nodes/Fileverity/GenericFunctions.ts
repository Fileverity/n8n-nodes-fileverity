import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

const BASE_URL = 'https://api.fileverity.com/v1';
const TERMINAL = ['succeeded', 'failed', 'canceled'];
const CONTENT_TYPES: Record<string, string> = {
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	pdf: 'application/pdf',
	docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	doc: 'application/msword',
	rtf: 'application/rtf',
	odt: 'application/vnd.oasis.opendocument.text',
	pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
	txt: 'text/plain',
	mp3: 'audio/mpeg',
	wav: 'audio/wav',
	m4a: 'audio/mp4',
	aac: 'audio/aac',
	ogg: 'audio/ogg',
	oga: 'audio/ogg',
	opus: 'audio/ogg',
	flac: 'audio/flac',
	webm: 'audio/webm',
	amr: 'audio/amr',
	'3gp': 'audio/3gpp',
	mp4: 'video/mp4',
	mov: 'video/quicktime',
	mkv: 'video/x-matroska',
};

export async function fileverityRequest(
	this: IExecuteFunctions,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	options: Partial<IHttpRequestOptions> = {},
): Promise<IDataObject> {
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'fileverityApi', {
			method,
			url: `${BASE_URL}${path}`,
			body,
			json: true,
			...options,
		})) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

export async function downloadReport(
	this: IExecuteFunctions,
	analysisId: string,
	locale: string,
): Promise<Buffer> {
	try {
		const data = (await this.helpers.httpRequestWithAuthentication.call(this, 'fileverityApi', {
			method: 'GET',
			url: `${BASE_URL}/analyses/${encodeURIComponent(analysisId)}/report.pdf`,
			qs: locale ? { locale } : {},
			encoding: 'arraybuffer',
			json: false,
		})) as ArrayBuffer;
		return Buffer.from(data);
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

export async function uploadInput(this: IExecuteFunctions, itemIndex: number): Promise<string> {
	const source = this.getNodeParameter('source', itemIndex) as string;
	if (source === 'url') {
		const url = this.getNodeParameter('url', itemIndex) as string;
		const imported = await fileverityRequest.call(this, 'POST', '/files', { url });
		return imported.id as string;
	}
	const property = this.getNodeParameter('binaryPropertyName', itemIndex) as string;
	const binary = this.helpers.assertBinaryData(itemIndex, property);
	const data = await this.helpers.getBinaryDataBuffer(itemIndex, property);
	const extension = (binary.fileExtension ?? binary.fileName?.split('.').pop() ?? '').toLowerCase();
	const contentType = CONTENT_TYPES[extension] ?? binary.mimeType;
	const created = await fileverityRequest.call(this, 'POST', '/files', {
		filename: binary.fileName,
		content_type: contentType,
		bytes: data.length,
	});
	const upload = created.upload as IDataObject | undefined;
	if (upload && !upload.test) {
		try {
			await this.helpers.httpRequest({
				method: 'PUT',
				url: upload.url as string,
				headers: upload.headers as IDataObject,
				body: data,
				json: false,
			});
		} catch (error) {
			throw new NodeOperationError(this.getNode(), error as Error, {
				itemIndex,
				message: 'The file could not be uploaded to Fileverity',
			});
		}
	}
	return created.id as string;
}

export async function createAnalysis(
	this: IExecuteFunctions,
	itemIndex: number,
	model: string,
	options: IDataObject,
): Promise<IDataObject> {
	const file = await uploadInput.call(this, itemIndex);
	const wait = this.getNodeParameter('waitForResult', itemIndex, true) as boolean;
	const body: IDataObject = { model, file };
	if (Object.keys(options).length) body.options = options;
	let analysis = await fileverityRequest.call(this, 'POST', '/analyses', body, {
		headers: wait ? { Prefer: 'wait=60' } : {},
	});
	const deadline = Date.now() + 15 * 60 * 1000;
	while (wait && !TERMINAL.includes(analysis.status as string) && Date.now() < deadline) {
		await sleep(3000);
		analysis = await fileverityRequest.call(this, 'GET', `/analyses/${analysis.id as string}`);
	}
	return analysis;
}
