use phux_core::{ActivationId, ExecState, ExitOutcome, Outcome};
use phux_core::{
    Actor, AuthorityId, Command, FreshKeys, InstanceId, LaunchSpec, NewResource, Op, OperationId,
    Org, ProcessLaunch, Registry, ResourceKey, SessionKey, Stamp,
};
use std::collections::BTreeMap;

#[link(wasm_import_module = "host")]
unsafe extern "C" {
    fn random() -> u32;
    fn now() -> f64;
}

struct Keys;
impl FreshKeys for Keys {
    fn fresh(&mut self) -> [u8; 16] {
        let mut bytes = [0; 16];
        for chunk in bytes.as_chunks_mut::<4>().0 {
            *chunk = unsafe { random() }.to_le_bytes();
        }
        bytes
    }
}

pub struct Session {
    pub(super) registry: Registry,
    resources: BTreeMap<u32, ResourceKey>,
}

impl Session {
    pub fn new() -> Self {
        let org = Org::new(
            AuthorityId::from_bytes(Keys.fresh()),
            SessionKey::from_bytes(Keys.fresh()),
            InstanceId::from_bytes(Keys.fresh()),
            Stamp(unsafe { now() } as u64),
        );
        Self {
            registry: Registry::new(org),
            resources: BTreeMap::new(),
        }
    }

    fn execute(&mut self, op: Op) -> Option<phux_core::Committed> {
        let actor = if op.is_report() {
            Actor::system()
        } else {
            Actor::owner()
        };
        let command = Command {
            operation: OperationId::from_bytes(Keys.fresh()),
            op,
        };
        let stamp = Stamp(unsafe { now() } as u64);
        let (_, changes) = self
            .registry
            .execute(&command, &actor, stamp, &mut Keys)
            .ok()?;
        self.registry.prune_receipts(stamp, 4);
        Some(changes)
    }

    pub fn spawn(&mut self, id: u32) -> bool {
        if id == 0 || self.resources.contains_key(&id) {
            return false;
        }
        let launch = LaunchSpec::Process(ProcessLaunch {
            argv: vec!["psychoscript".into()],
            cwd: None,
            env: vec![],
        });
        let Some(mut changes) = self.execute(Op::ResourceCreate {
            session: None,
            resource: NewResource::child(launch, None),
            placement: None,
        }) else {
            return false;
        };
        let Some((key, _)) = changes.resources_added.pop() else {
            return false;
        };
        self.execute(Op::ActivationStarted {
            resource: key,
            activation: ActivationId::FIRST,
            proc: None,
        })
        .expect("new browser process");
        self.resources.insert(id, key);
        true
    }

    pub fn remove(&mut self, id: u32) -> bool {
        let Some(&resource) = self.resources.get(&id) else {
            return false;
        };
        if self
            .execute(Op::ActivationEnded {
                resource,
                activation: ActivationId::FIRST,
                state: ExecState::Completed,
                outcome: Outcome::Exit(ExitOutcome::UNKNOWN),
                diagnostic: None,
            })
            .is_none()
        {
            return false;
        }
        self.resources.remove(&id);
        true
    }

    pub fn record(&self, id: u32) -> Option<&phux_core::Resource> {
        let handle = self.registry.resource_id(self.resources.get(&id)?)?;
        self.registry.record(handle)
    }
}
