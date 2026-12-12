/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Emitter } from '../../../../base/common/event.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { ICommandService } from '../../../../platform/commands/common/commands.js';
import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IOnboardingService } from '../common/onboardingService.js';

/** PO-Code opens its local work surface without requiring a Copilot account. */
class ProjectWelcome extends Disposable implements IOnboardingService {
	declare readonly _serviceBrand: undefined;
	private readonly dismissed = this._register(new Emitter<void>());
	readonly onDidDismiss = this.dismissed.event;

	constructor(@ICommandService private readonly commands: ICommandService) {
		super();
	}

	async show(): Promise<void> {
		try {
			await this.commands.executeCommand('poCode.open');
		} finally {
			this.dismissed.fire();
		}
	}
}

registerSingleton(IOnboardingService, ProjectWelcome, InstantiationType.Delayed);
