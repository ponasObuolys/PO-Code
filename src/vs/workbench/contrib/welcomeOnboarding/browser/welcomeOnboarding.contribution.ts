/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Emitter } from '../../../../base/common/event.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { CommandsRegistry, ICommandService } from '../../../../platform/commands/common/commands.js';
import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IViewsService } from '../../../services/views/common/viewsService.js';
import { IOnboardingService } from '../common/onboardingService.js';

// A toolbar click moves focus back into the webview. The usual shortcuts would
// just refocus an already visible view. Use actual visibility for these buttons.
CommandsRegistry.registerCommand('poCode.toggleView', async (accessor, target: string, showOnly: boolean) => {
	const views = accessor.get(IViewsService);
	if (target === 'terminal') {
		if (!showOnly && views.isViewVisible('terminal')) {
			views.closeView('terminal');
		} else {
			await views.openView('terminal', true);
		}
		return;
	}
	const id = target === 'files' ? 'workbench.view.explorer' : target === 'changes' ? 'workbench.view.scm' : undefined;
	if (id) {
		if (!showOnly && views.isViewContainerVisible(id)) {
			views.closeViewContainer(id);
		} else {
			await views.openViewContainer(id, true);
		}
	}
});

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
