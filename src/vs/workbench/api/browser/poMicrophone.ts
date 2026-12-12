/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { mainWindow } from '../../../base/browser/window.js';
import { FileAccess } from '../../../base/common/network.js';
import { isNative } from '../../../base/common/platform.js';
import { isEqual, joinPath } from '../../../base/common/resources.js';
import { localize } from '../../../nls.js';
import { createPcmCaptureNode, IPcmCaptureNode } from '../../contrib/chat/browser/pcmCaptureWorklet.js';
import { IWebview } from '../../contrib/webview/browser/webview.js';

interface Recording {
	stream?: MediaStream;
	context?: AudioContext;
	processor?: IPcmCaptureNode;
	timeout?: number;
	samples: Float32Array;
	length: number;
	ending: boolean;
}

type RecordingEvent = { type: 'micStart' | 'micReady' | 'micCancel' }
	| { type: 'micError'; text: string }
	| { type: 'micAudio'; samples: Float32Array };

/** Only the local, bundled PO-Code panel can invoke this bridge. Other webviews retain their original permissions. */
export function isPoPanel(webview: IWebview): boolean {
	return isNative && webview.extension?.id.value === 'ponas-obuolys.po-code'
		&& isEqual(webview.extension.location, joinPath(FileAccess.asFileUri(''), '..', 'extensions', 'po-code'));
}

/** Microphone ownership stays in the application, never in the recognition subprocess. */
export class PoMicrophone {
	private current?: Recording;

	constructor(private readonly send: (event: RecordingEvent) => void) { }

	async begin(): Promise<void> {
		if (this.current || !mainWindow.document.hasFocus()) {
			return;
		}
		const session: Recording = { samples: new Float32Array(16000 * 60), length: 0, ending: false };
		this.current = session;
		this.send({ type: 'micStart' });
		try {
			const stream = await mainWindow.navigator.mediaDevices.getUserMedia({
				audio: { channelCount: 1, sampleRate: 16000, echoCancellation: true, noiseSuppression: true },
				video: false
			});
			// A button release or lost focus during the OS prompt invalidates this recording.
			if (this.current !== session) {
				stream.getTracks().forEach(track => track.stop());
				return;
			}
			session.stream = stream;
			const context = session.context = new mainWindow.AudioContext({ sampleRate: 16000 });
			const source = context.createMediaStreamSource(stream);
			const processor = await createPcmCaptureNode(mainWindow, context, 320, samples => {
				const chunk = samples.subarray(0, session.samples.length - session.length);
				session.samples.set(chunk, session.length);
				session.length += chunk.length;
			});
			if (this.current !== session) {
				processor.node.port.onmessage = null;
				processor.node.disconnect();
				return;
			}
			session.processor = processor;
			source.connect(processor.node);
			processor.node.connect(context.destination);
			session.timeout = mainWindow.setTimeout(() => { void this.finish(); }, 60000);
			this.send({ type: 'micReady' });
		} catch (error) {
			if (this.current === session) {
				this.clear(session);
				const text = error instanceof DOMException && error.name === 'NotAllowedError'
					? localize('po.mic.denied', "Allow PO-Code to use the microphone in system settings.")
					: localize('po.mic.failed', "Could not open the microphone. Check the input device and try again.");
				this.send({ type: 'micError', text });
			}
		}
	}

	async finish(): Promise<void> {
		const session = this.current;
		if (!session || session.ending) {
			return;
		}
		session.ending = true;
		session.stream?.getTracks().forEach(track => track.stop());
		if (session.processor) {
			await session.processor.flush().catch(() => undefined);
		}
		if (session !== this.current) {
			return;
		}
		this.clear(session);
		if (session.length < 3200) {
			this.send({ type: 'micError', text: localize('po.mic.short', "Hold the button until the microphone is ready, then speak.") });
		} else {
			this.send({ type: 'micAudio', samples: session.samples.slice(0, session.length) });
		}
	}

	dispose(): void {
		if (this.current) {
			this.clear(this.current);
			this.send({ type: 'micCancel' });
		}
	}

	private clear(session: Recording): void {
		this.current = undefined;
		mainWindow.clearTimeout(session.timeout);
		session.stream?.getTracks().forEach(track => track.stop());
		if (session.processor) {
			session.processor.node.port.onmessage = null;
			session.processor.node.disconnect();
		}
		void session.context?.close().catch(() => undefined);
	}
}
