import React, {useState} from 'react';
import {Box, Text} from 'ink';
import type {UiModule, UiViewProps} from '../../../../src/api.js';
import {taskForm, type TaskFormSpec, type TaskFormValues} from './task-form.js';

/** The form's fields as the service sends them (no functions): `form` names it when it saves. */
type FormProps = Omit<TaskFormSpec, 'save' | 'validateKey' | 'onDone'> & {form: string};

/**
 * The task form in a yena app: the console's form, its save a call to the service (the form stays open with the
 * reason when the service refuses it).
 */
function RemoteForm({props, call, control}: UiViewProps & {props: FormProps}) {
	const [error, setError] = useState<string | undefined>(undefined);
	const [busy, setBusy] = useState(false);
	const submit = (values: TaskFormValues, action: 'save' | 'discuss'): void => {
		setBusy(true);
		setError(undefined);
		call('save', {form: props.form, values, action}).then(
			() => control.close(),
			(err: Error) => {
				setBusy(false);
				setError(err.message);
			},
		);
	};
	const form = taskForm(control, {
		...props,
		save: () => undefined,
		onDone: () => undefined,
		submit,
		validateKey: (key, taken) => (taken.some(t => t.toLowerCase() === key.toLowerCase()) ? `${key} is already there` : undefined),
	});
	return (
		<Box flexDirection="column">
			{form as React.ReactElement}
			{busy && <Text dimColor>Saving…</Text>}
			{error !== undefined && <Text color="red">{error}</Text>}
		</Box>
	);
}

const ui: UiModule = {
	views: {
		form: p => <RemoteForm {...p} props={p.props as FormProps} />,
	},
};

export default ui;
